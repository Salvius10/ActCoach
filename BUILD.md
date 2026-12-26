# Voice Acting Coach: build guide

Read `PLAN.md` first. This file is the technical source of truth.

## 0. Rules for Claude Code

- Build in the phase order in `PLAN.md`. Stop at each phase check and show the result before going on.
- Create the files in sections 4, 7 and 8 exactly as written. The engine and training script were run on real acted speech. The Sarvam client's requests were checked against SDK 0.1.52 with a stand-in server, **not** with a live key, so test it first.
- An LLM never produces or changes a score. Code measures and scores. The LLM writes scenes and words tips.
- Do not add LangChain, a database, logins, voice cloning, face tracking or an extra ML framework.
- Never commit `.env`, voice recordings or anything under `data/`.
- For Sarvam questions, use its docs instead of memory: `claude mcp add --transport http sarvam-docs https://docs.sarvam.ai/_mcp/server`
- If a measured result disagrees with this file, report it. Don't adjust numbers silently to make a test pass.

## 1. Architecture

```mermaid
flowchart TD
  subgraph Browser["Browser (Next.js)"]
    MIC[Mic check] --> SCENE[Scene screen] --> REC[Recorder] --> RES[Results]
  end
  subgraph Server["FastAPI server"]
    WAV[ffmpeg to 16 kHz mono] --> ENG[Engine: dials + emotion model]
    ENG --> SCORE[Scorer]
    SCORE --> BETTER[Better take]
  end
  subgraph Sarvam["Sarvam APIs"]
    LLM[Sarvam 105B]
    STT[Saaras v4]
    TTS[Bulbul v4 Flash]
  end
  LLM -- scene + hidden styles --> SCENE
  TTS -- partner line --> SCENE
  REC --> WAV
  WAV --> STT -- word times --> ENG
  SCORE -- measured misses --> LLM -- tips --> RES
  SCORE --> RES
  BETTER --> RES
```

**Order inside one take:** convert → transcribe → measure → score → then tips and better take **in parallel**. Measuring waits for the word times because they also mark where speech starts and ends.

**No database.** Scenes sit in server memory for 2 hours. The baseline lives in the browser. Audio is deleted when the request ends.

## 2. Repo layout

```
voice-acting-coach/
  PLAN.md  BUILD.md  README.md  .gitignore  .env.example
  backend/
    main.py              # FastAPI routes, scene store, usage caps
    rounds.py            # runs one take from start to finish
    prompts.py           # section 6
    sarvam_api.py        # section 4
    engine.py            # section 7
    fallback_scenes.json # 3 scenes per language, same shape as SCENE
    model/emotion.json   # made by training; the app must run without it
    scripts/train_emotion.py  scripts/try_take.py
    tests/
    requirements.txt  requirements-train.txt  Dockerfile
  frontend/              # Next.js app router, TypeScript, Tailwind
  data/                  # voice clips, git-ignored
```

## 3. Setup

`backend/requirements.txt` (`fastapi` and `uvicorn` can be the current versions; the rest are the ones tested)

```
fastapi
uvicorn[standard]
python-multipart
sarvamai==0.1.52
opensmile==2.6.0
praat-parselmouth==0.4.7
numpy==2.5.3
soundfile==0.14.0
```

`requirements-train.txt` adds `scikit-learn==1.9.1`. `ffmpeg` must be installed on the machine. Tested on Python 3.13.

| Variable | Where | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | backend | secret, never sent to the browser |
| `ALLOWED_ORIGIN` | backend | the frontend URL, for CORS |
| `ROUNDS_PER_VISITOR_HOUR` | backend | default 20 |
| `ROUNDS_PER_DAY` | backend | default 400, protects the credits |
| `NEXT_PUBLIC_API_URL` | frontend | backend URL |

## 4. Sarvam client: `backend/sarvam_api.py`

```python
import base64, json, os
from sarvamai import SarvamAI

_client = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"], timeout=30)
VOICES = {"ta-IN": "aravind_ta_suspense", "hi-IN": "mukul_hi_suspense", "en-IN": "varun_en_suspense"}
_enum = lambda *v: {"type": "string", "enum": list(v)}
_obj = lambda **p: {"type": "object", "properties": p, "required": list(p), "additionalProperties": False}
_num, _str = {"type": "number"}, {"type": "string"}

STYLE = _obj(name=_str, pitch=_enum("lower", "normal", "higher"), pace=_enum("slower", "normal", "faster"),
             pauses=_enum("few", "some", "many"), loudness=_enum("softer", "normal", "louder"),
             strength=_enum("low", "medium", "high"), pause_before_word={"type": "integer"},
             emotions=_obj(angry=_num, happy=_num, sad=_num, fear=_num))
SCENE = _obj(title=_str, setup=_str, character=_str, partner_line=_str, dialogue=_str,
             styles={"type": "array", "items": STYLE})
TIPS = _obj(praise=_str, tips={"type": "array", "items": _str})


def ask(system: str, user: str, name: str, schema: dict, think: bool) -> dict:
    r = _client.chat.completions(
        model="sarvam-105b", max_tokens=4000 if think else 600,
        reasoning_effort="low" if think else None,      # None switches reasoning off, which is faster
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        response_format={"type": "json_schema", "json_schema": {"name": name, "strict": True, "schema": schema}})
    return json.loads(r.choices[0].message.content)


def transcribe(wav: str, language: str) -> list[dict]:
    with open(wav, "rb") as f:
        r = _client.speech_to_text.transcribe(file=("take.wav", f, "audio/wav"), model="saaras:v4", mode="verbatim",
                                              language_code=language, timestamp_granularity="word")
    return [{"text": w.text, "start": w.start, "end": w.end} for w in r.words or []]


def speak(text: str, language: str) -> bytes:
    r = _client.text_to_speech.convert(text=text, language_code=language, model="bulbul:v4-flash",
                                       speaker=VOICES[language], temperature=.8, output_audio_codec="wav")
    return base64.b64decode(r.audios[0])
```

Notes:

- The Saaras REST call takes audio up to 30 seconds. The recorder stops at 25.
- `verbatim` keeps fillers and repeats, which matters for pace.
- Some words come back with `start` and `end` as null. The engine already handles that.
- Bulbul has no emotion tags. The style comes from the voice ID. Other voices in the SDK: `vijay_ta_narration`, `gokul_ta_narration`, `roopa_hi_narration`, `simran_en_narration`, `rustom_en_suspense`.
- Sarvam's docs disagree on whether v4 Flash accepts `pitch` and `loudness`, so this app doesn't use them.

## 5. API

| Route | In | Out |
|---|---|---|
| `POST /api/mic-check` | form: `audio`, `language` | `{baseline, warnings}` |
| `POST /api/scenes` | `{language, mood?}` | `{scene_id, title, setup, character, partner_line, dialogue}` |
| `GET /api/scenes/{id}/cue` | | partner line as `audio/wav`, cached per scene |
| `POST /api/takes` | form: `audio`, `scene_id`, `baseline` (JSON) | see below |
| `GET /api/health` | | `{ok, emotion_model: bool}` |

- `styles` stays on the server. Never return it with the scene.
- `baseline` holds only `rate`, `pause_share` and the six features named in `SPREAD`, plus the language. Validate it, because it comes from the browser.
- Mic-check lines are fixed, neutral and one per language, 8-12 words long. The baseline language must match the scene language, because pace is counted in letters per second.

Response of `POST /api/takes`:

```json
{
  "score_name": "Performance score",
  "total": 72,
  "flat": false,
  "style": "bitter rage",
  "bars": {"pace": {"got": 7.5, "of": 10, "side": "too_high"}, "emotion": {"got": 41.0, "of": 50, "side": "ok"}},
  "praise": "...",
  "tips": ["...", "..."],
  "words": [{"text": "forgive", "start": 1.2, "end": 1.6}],
  "better_take": "<base64 wav or null>",
  "warnings": []
}
```

`score_name` is `"Delivery score"` when `emotion.json` is missing, and the emotion bar is then absent.

### One take: `rounds.py`

1. Reject files over 5 MB. Save to a temp folder that is always deleted. `engine.to_wav`.
2. `transcribe(wav, language)`.
3. `same_lines(dialogue, words) < 0.5` → error `DIFFERENT_LINES`.
4. `take = measure(wav, words)`, then `d = dials(take, baseline)`.
5. `emo = model.predict(take["features"])`. Use the raw features here, not the baseline difference: subtracting it didn't help in testing.
6. For each style, make a copy with `pause_before_word = spoken_index(dialogue, words, value)`, treating `-1` as `None`.
7. `result = score(styles, d, emo, words)`.
8. In parallel: tips (section 6), and `better_take` using `plan_edits` for the winning style.
9. If tips or better take fail, still return the score, with template tips or `null`.

### Errors

Return `{"error": CODE, "message": "..."}` with a message a user can act on.

| Code | HTTP | Message |
|---|---|---|
| `NOT_ENOUGH_SPEECH` | 422 | We couldn't hear you clearly. Move closer and try again. |
| `DIFFERENT_LINES` | 422 | That didn't match the dialogue. Read the lines on screen. |
| `SCENE_EXPIRED` | 404 | This scene has expired. Pick a new one. |
| `BUSY` | 503 | Our voice service is busy. Try again in a moment. |
| `LIMIT_REACHED` | 429 | You've reached the limit for now. Come back in an hour. |

If `clipped` is true, don't fail. Add the warning "Your mic is distorting. Hold the phone a little further away."

## 6. LLM prompts: `backend/prompts.py`

**Scene** (`ask(..., name="scene", schema=SCENE, think=True)`):

```
You write short acting exercises for a voice coach app.
Write everything the user sees in {language_name}, in its own script. Style names are in English.

- setup: at most 30 words. Say who the character is, what just happened and how they feel.
- partner_line: at most 15 words. The other character says it just before the user speaks.
- dialogue: 12 to 30 words, original, natural to say aloud, with no digits, stage directions or emojis.
- The words must make sense with more than one emotion.
- styles: 2 or 3 clearly different and equally valid ways to perform the dialogue.
  - emotions: weights for angry, happy, sad and fear that add up to 1. Use at most two above 0.
  - pause_before_word: the 0-based position, counting words split by spaces, of the one word that most
    deserves a pause before it. Never 0. Use -1 if no pause matters.
  - A style must not need whispering.
- Never use lines from real films, songs or books, or real people's names.
- No sexual content, no self-harm, no slurs. Villains and death scenes are fine.
```

User message: the mood if one was given, otherwise a random pick from a list kept in code (dying villain, betrayed friend, proud parent, lottery winner, lost traveller, and so on), so scenes vary.

After the call, check with Pydantic: 2-3 styles, `pause_before_word` inside the dialogue, emotion weights above 0. Divide the weights by their sum. If it's invalid, retry once, then use `fallback_scenes.json`.

**Tips** (`ask(..., name="tips", schema=TIPS, think=False)`):

```
You are a warm, direct acting coach. Write in {language_name}.
You get measured facts about one take as JSON. Use only those facts.
- praise: one sentence, at most 15 words, about the strongest bar.
- tips: one or two, at most 20 words each, about the biggest misses. Say what to do next time, and name
  the exact word when one is given.
- Never mention numbers, points or scores.
- Never say which emotion you heard. Say what didn't come through yet, for example "the sadness isn't
  clear yet".
- If flat is true, the first tip is about committing to the feeling.
```

Send only: scene setup, dialogue, winning style name, `flat`, the best bar, the two bars with the biggest share of points lost (each with `side`), `missed_word` and `rushed_words(words)`.

Keep a template tip for every bar and side as the fallback, such as `pace/too_high`: "Slow down and let each phrase land."

## 7. Engine: `backend/engine.py`

```python
import json, subprocess, threading, unicodedata
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np, opensmile, parselmouth, soundfile as sf
from parselmouth.praat import call

SR = 16000
_lock = threading.Lock()
_smile = opensmile.Smile(opensmile.FeatureSet.eGeMAPSv02, opensmile.FeatureLevel.Functionals)
F0, RANGE, DB = ("F0semitoneFrom27.5Hz_sma3nz_amean", "F0semitoneFrom27.5Hz_sma3nz_pctlrange0-2",
                 "equivalentSoundLevel_dBp")
ALPHA, HAMM, SLOPE = ("alphaRatioV_sma3nz_amean", "hammarbergIndexV_sma3nz_amean", "slopeV500-1500_sma3nz_amean")
# "Normal spread" of each measure, from 759 acted takes by 24 speakers.
SPREAD = {F0: 5.273, RANGE: 2.759, DB: 9.719, ALPHA: 4.433, HAMM: 4.492, SLOPE: 0.00475}
EMOTIONS = ["angry", "happy", "sad", "fear", "neutral"]


def to_wav(src: str, dst: str) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", str(SR),
                    "-c:a", "pcm_s16le", dst], check=True, timeout=30)


def letters(t: str) -> int:
    return sum(unicodedata.category(c).startswith("L") for c in t)


def timed(words: list[dict]) -> list[dict]:
    """Saaras can return start/end = null for a word it couldn't time. Drop those."""
    return [w for w in words if w["start"] is not None and w["end"] is not None and w["end"] > w["start"]]


def norm(t: str) -> str:
    """Lower-case, keep letters and vowel signs (category M matters in Indian scripts), drop punctuation."""
    return "".join(c for c in t.lower() if unicodedata.category(c)[0] in "LM")


def same_lines(dialogue: str, words: list[dict]) -> float:
    """0..1: how much of the scripted dialogue was actually spoken."""
    return SequenceMatcher(None, norm(dialogue), norm("".join(w["text"] for w in words)), autojunk=False).ratio()


def spoken_index(dialogue: str, words: list[dict], i: int | None) -> int | None:
    """Scripted word number -> position in the transcript (people skip, repeat and add words)."""
    if i is None:
        return None
    a, b = [norm(t) for t in dialogue.split()], [norm(w["text"]) for w in words]
    for m in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        if m.a <= i < m.a + m.size:
            return m.b + i - m.a
    best = max(range(len(b)), key=lambda j: SequenceMatcher(None, a[i], b[j]).ratio() - abs(i - j) * .1, default=None)
    return best if best is not None and SequenceMatcher(None, a[i], b[best]).ratio() >= .6 else None


def rushed_words(words: list[dict]) -> list[str]:
    w = [i for i in timed(words) if letters(i["text"]) >= 3]
    r = [letters(i["text"]) / (i["end"] - i["start"]) for i in w]
    return [i["text"] for i, v in zip(w, r) if v > 1.6 * float(np.median(r))][:2] if len(w) >= 4 else []


def measure(wav: str, words: list[dict]) -> dict:
    x, _ = sf.read(wav, dtype="float32")
    w = timed(words)
    if len(w) < 2:
        raise ValueError("NOT_ENOUGH_SPEECH")
    a, b = max(0, int((w[0]["start"] - .1) * SR)), min(len(x), int((w[-1]["end"] + .1) * SR))
    with _lock:
        f = _smile.process_signal(x[a:b], SR).iloc[0].to_dict()
    gaps = [n["start"] - p["end"] for p, n in zip(w, w[1:])]
    pause = sum(g for g in gaps if g >= .25)
    total = w[-1]["end"] - w[0]["start"]
    return {"features": f, "rate": float(sum(letters(i["text"]) for i in w) / max(total - pause, .1)),
            "pause_share": float(pause / total), "clipped": bool(np.mean(np.abs(x) > .99) > .001)}


def dials(take: dict, base: dict) -> dict:
    d = lambda k: take["features"][k] - base["features"][k]
    z = lambda k: d(k) / SPREAD[k]
    tension = (z(ALPHA) - z(HAMM) + z(SLOPE)) / 3
    return {"pace": take["rate"] / base["rate"], "pauses": take["pause_share"], "pitch": d(F0), "loudness": d(DB),
            "tension": tension, "melody": z(RANGE), "strength": (z(DB) + z(F0) + tension) / 3}


class EmotionModel:
    """Logistic regression stored as plain JSON, so the server needs no scikit-learn."""
    def __init__(self, path: str):
        self.m = json.loads(Path(path).read_text()) if Path(path).exists() else None

    def predict(self, features: dict) -> dict | None:
        if not self.m:
            return None
        x = (np.array([features[k] for k in self.m["features"]]) - self.m["mean"]) / self.m["scale"]
        s = np.array(self.m["coef"]) @ x + self.m["intercept"]
        p = np.exp(s - s.max())
        return dict(zip(self.m["classes"], (p / p.sum()).round(4).tolist()))


# label -> (low, high); tol = how far outside the range before the score reaches 0
RANGES = {
    "pace":     ({"slower": (.55, .90), "normal": (.85, 1.15), "faster": (1.10, 1.60)}, .25),
    "pauses":   ({"few": (0, .10), "some": (.06, .22), "many": (.18, .45)}, .12),
    "pitch":    ({"lower": (-8, -1), "normal": (-2, 2), "higher": (2, 12)}, 4),
    "loudness": ({"softer": (-15, -2), "normal": (-3, 3), "louder": (3, 20)}, 6),
    "strength": ({"low": (-1, .5), "medium": (.5, 1.2), "high": (1.2, 3)}, .6),
}


def in_range(name: str, label: str, v: float) -> tuple[float, str]:
    table, tol = RANGES[name]
    lo, hi = table[label]
    miss = lo - v if v < lo else v - hi if v > hi else 0
    return max(0.0, 1 - miss / tol), "too_low" if v < lo else "too_high" if v > hi else "ok"


def score_style(style: dict, d: dict, emo: dict | None, words: list[dict]) -> dict:
    """Delivery = five bars x 10 points. Emotion = 50 points. A flat read then loses marks on the total."""
    bars = {}
    for k in RANGES:
        s, side = in_range(k, style[k], d[k])
        bars[k] = {"got": 10 * s, "of": 10, "side": side}
    i = style.get("pause_before_word")
    if i and 0 < i < len(words) and words[i]["start"] is not None and words[i - 1]["end"] is not None:
        hit = words[i]["start"] - words[i - 1]["end"] >= .3
        bars["pauses"]["got"] = bars["pauses"]["got"] / 2 + (5 if hit else 0)
        bars["pauses"]["missed_word"] = None if hit else words[i]["text"]
    total = sum(b["got"] for b in bars.values())
    flat = False
    if emo is None:
        total *= 2                                   # no model file: delivery only, UI title "Delivery score"
    else:
        match = sum(min(style["emotions"].get(e, 0), emo[e]) for e in EMOTIONS)
        bars["emotion"] = {"got": 50 * min(1, match / .5), "of": 50, "side": "ok" if match >= .4 else "too_low"}
        total = (total + bars["emotion"]["got"]) * (1 - emo["neutral"]) ** .5
        flat = max(emo, key=emo.get) == "neutral"
    for b in bars.values():
        b["got"] = round(float(b["got"]), 1)
    return {"style": style["name"], "total": round(float(total)), "flat": flat, "bars": bars}


def score(styles: list[dict], d: dict, emo: dict | None, words: list[dict]) -> dict:
    return max((score_style(s, d, emo, words) for s in styles), key=lambda r: r["total"])


def plan_edits(style: dict, d: dict) -> dict:
    """Move each measure to the nearest edge of its target range, within limits that still sound natural."""
    def gap(k):
        lo, hi = RANGES[k][0][style[k]]
        return lo - d[k] if d[k] < lo else hi - d[k] if d[k] > hi else 0.0
    pace_target = d["pace"] + gap("pace")
    return {"semitones": float(np.clip(gap("pitch"), -3, 3)), "gain_db": float(np.clip(gap("loudness"), -6, 6)),
            "stretch": float(np.clip(d["pace"] / pace_target, .8, 1.25)), "pause_before_word": style.get("pause_before_word")}


def better_take(wav: str, words: list[dict], e: dict, out: str) -> None:
    x, _ = sf.read(wav, dtype="float64")
    i = e["pause_before_word"]
    if i and 0 < i < len(words) and words[i]["start"] is not None and words[i - 1]["end"] is not None:
        gap = words[i]["start"] - words[i - 1]["end"]
        if gap < .3:
            c, n = int((words[i]["start"] + words[i - 1]["end"]) / 2 * SR), int(.01 * SR)
            L, R = x[:c].copy(), x[c:].copy()
            L[-n:] *= np.linspace(1, 0, n); R[:n] *= np.linspace(0, 1, n)
            x = np.concatenate([L, np.zeros(int((.5 - max(gap, 0)) * SR)), R])
    snd = parselmouth.Sound(x, SR)
    man = call(snd, "To Manipulation", .01, 75, 500)
    if abs(e["semitones"]) > .1:
        pt = call(man, "Extract pitch tier")
        call(pt, "Shift frequencies", snd.xmin, snd.xmax, e["semitones"], "semitones")
        call([pt, man], "Replace pitch tier")
    if abs(e["stretch"] - 1) > .02:
        dt = call("Create DurationTier", "d", snd.xmin, snd.xmax)
        call(dt, "Add point", snd.xmin, e["stretch"])
        call([dt, man], "Replace duration tier")
    y = call(man, "Get resynthesis (overlap-add)").values[0] * 10 ** (e["gain_db"] / 20)
    sf.write(out, y * min(1, .97 / max(np.abs(y).max(), 1e-9)), SR, subtype="PCM_16")
```

### What the numbers mean

- **Dial** = (take − mic check) ÷ normal spread. 0 means the user's normal voice.
- **Strength** = average of loudness, pitch height and tension. In testing it told strong from normal acting in 95 of 96 same-actor comparisons.
- **Tension** compares sharp, high-frequency sound with low sound. It rises when the voice is clenched or shouting.
- **`RANGES` are starting guesses.** Pitch, loudness and strength are informed by the test data. Pace and pauses are not. Tune all of them on real takes and keep them in this one table.

### What testing showed

English is RAVDESS (24 actors) and German is EmoDB (10 speakers). Both are studio recordings. **Nothing has been tested on Indian speech or phone mics yet.**

| Check, on speakers the model never heard | English | German |
|---|---|---|
| Five emotions named correctly (guessing gets 20%) | 59% | 70% |
| Average score, right emotion | 72 | 75 |
| Average score, wrong emotion | 44 | 43 |
| Average score, flat read | 30 | 19 |

The averages cover pitch, loudness, strength and emotion only, because those recordings have no word times.

## 8. Emotion model: `backend/scripts/train_emotion.py`

This is logistic regression on 71 voice measurements. It trains in well under a second on a laptop. Measuring takes about 0.1 seconds a clip.

```python
"""python train_emotion.py data/clips model/emotion.json
data/clips/<angry|happy|sad|fear|neutral>/<speaker>_<anything>.wav"""
import json, sys
from pathlib import Path
import numpy as np, opensmile, soundfile as sf
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import GroupKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

src, out = Path(sys.argv[1]), Path(sys.argv[2])
smile = opensmile.Smile(opensmile.FeatureSet.eGeMAPSv02, opensmile.FeatureLevel.Functionals)
# Loudness depends on the mic, not the actor. Dropping it cost no accuracy in testing.
cols = [c for c in smile.feature_names if not any(k in c for k in ("oudness", "equivalent", "Flux"))]


def trim(x, sr, n=320):
    """Cut leading and trailing silence. The server does the same using word times, so the two must match."""
    e = np.array([np.sqrt(np.mean(x[i:i + n] ** 2) + 1e-12) for i in range(0, len(x) - n, n)])
    k = np.where(20 * np.log10(e / e.max()) > -35)[0]
    return x[max(0, k[0] * n - sr // 10):(k[-1] + 1) * n + sr // 10]


X, y, spk = [], [], []
for f in sorted(src.glob("*/*.wav")):
    x, sr = sf.read(f, dtype="float32")
    assert sr == 16000 and x.ndim == 1, f"{f} must be 16 kHz mono (run to_wav first)"
    X.append(smile.process_signal(trim(x, sr), sr).iloc[0][cols].to_numpy(float)); y.append(f.parent.name); spk.append(f.name.split("_")[0])
X, y = np.array(X), np.array(y)
make = lambda: make_pipeline(StandardScaler(), LogisticRegression(C=.05, max_iter=3000, class_weight="balanced"))
pred = cross_val_predict(make(), X, y, groups=spk, cv=GroupKFold(min(10, len(set(spk)))))
print(f"{len(y)} clips, {len(set(spk))} speakers. Accuracy on unseen speakers: {np.mean(pred == y):.2f}")
print(classification_report(y, pred))
m = make().fit(X, y); sc, lr = m[0], m[1]
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({"features": cols, "classes": lr.classes_.tolist(), "mean": sc.mean_.tolist(),
                           "scale": sc.scale_.tolist(), "coef": lr.coef_.tolist(), "intercept": lr.intercept_.tolist()}))
```

### Recording the training clips

- At least 5 people, 20 clips each: 4 lines × 5 emotions (`angry`, `happy`, `sad`, `fear`, `neutral`).
- Everyone says the **same** lines in all five emotions, so the model learns the voice and not the words.
- Use ordinary phones in a quiet room, since that's what users will have.
- Convert each clip with `engine.to_wav`, then save as `data/clips/<emotion>/<speaker>_<number>.wav`. The speaker name must come before the first underscore, because the accuracy test keeps speakers apart.
- Get each person's clear permission.

**About EmoTa (public Tamil dataset):** its licence allows academic, non-commercial use, needs a signed usage agreement and bans sharing the data in any form. Use it only if you accept those terms, and then don't commit its clips or a model trained on it without asking its authors. Your own recordings avoid all this.

## 9. Frontend

One page that moves through `mic-check → scene → recording → analysing → results`.

**Recorder**

```ts
const stream = await navigator.mediaDevices.getUserMedia({
  audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false, channelCount: 1 },
});
const settings = stream.getAudioTracks()[0].getSettings();
if (settings.autoGainControl) showWarning("Your browser is adjusting the volume, so loudness may be less accurate.");
const mimeType = ["audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
```

- The mic needs HTTPS, or `localhost`.
- Start recording only **after** the partner line has finished, or it leaks into the take.
- Stop automatically at 25 seconds and show the time left.
- Use identical mic settings for the mic check and the take.
- Save the baseline in `localStorage` per language, with the mic's `deviceId`. Ask for a new mic check if either changes. Wrap storage calls in try/catch.

**Results**

- Show the score first, then praise and tips, then the bars, then two players: "Your take" and "Better take".
- On retry, show the change for each bar ("Pauses +4").
- Show the winning style as "You played it as: bitter rage", so users see there's more than one right way.
- When the emotion is weak, say "the feeling isn't clear yet". Never say "you sounded happy". The model is wrong too often to state that as a fact.
- Design for phones first: large record button, no sideways scrolling, bars labelled with words as well as colour.

## 10. Usage caps and privacy

- Count rounds per IP address per hour and in total per day, in memory. Return `LIMIT_REACHED` when over.
- Run a single server process (`--workers 1`), since scenes and counts are in memory.
- Never log audio, transcripts or the API key.
- Tell users on the mic-check screen: "Your recording is sent to Sarvam to time the words, and we delete our copy after scoring."

## 11. Tests

Use `pytest`, and mock Sarvam in every automated test.

- `in_range`: inside, just outside and far outside the range.
- `score`: the same take scores lower when `emo["neutral"]` is higher. Works with `emo=None`.
- `spoken_index`: repeated words, a missing word, and Tamil text.
- `same_lines`: matching text is near 1, unrelated text is under 0.5.
- `measure`: raises `NOT_ENOUGH_SPEECH` with fewer than two timed words.
- `better_take`: the output is valid, and longer when a pause is added.
- API: every error code, no `styles` in the scene response, temp files gone afterwards.
- `scripts/try_take.py mic.wav take.wav ta-IN "dialogue"`: prints dials, emotion and score using the real Sarvam key.

## 12. Deploy

`backend/Dockerfile` (not yet built or run, so check it early)

```dockerfile
FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
```

- Frontend on Vercel. Backend on any host that runs Docker.
- Set `ALLOWED_ORIGIN` to the real frontend URL.
- Some free hosts sleep when idle. Open the app a few minutes before any demo.

## 13. Licences to know about

- **openSMILE:** non-commercial use only. Get a commercial licence or replace it before charging money.
- **parselmouth:** GPLv3. This affects how you may license code you distribute with it.
- This is a heads-up, not legal advice.
