import json, shutil, subprocess, threading, unicodedata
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


def _find_ffmpeg() -> str:
    """System ffmpeg (Docker, Linux, macOS). On a Windows dev box without it, use the imageio-ffmpeg binary."""
    if p := shutil.which("ffmpeg"):
        return p
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return "ffmpeg"


FFMPEG = _find_ffmpeg()


def to_wav(src: str, dst: str) -> None:
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", str(SR),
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
