# Build log

What exists so far, what's verified, and what's left. Errors and their fixes are in `error.md`.
Plan: `PLAN.md`. Technical source of truth: `BUILD.md`.

## Status by phase (as of 26 Dec 2026, night)

| Phase | State |
|---|---|
| 1. Prove the measurements | Code done and running end-to-end with the real key. **Needs a human:** record the same line flat/sad/angry/happy/afraid on a real phone and run `try_take.py` |
| 2. Emotion model | **Placeholder.** Teammate is training it. App runs in "Delivery score" mode until `backend/model/emotion.json` appears |
| 3. Backend | ✅ **Phase check passed:** full round over HTTP with the real key in en-IN and ta-IN. 154 tests pass (Sarvam mocked). Docker image not built (no Docker on this machine) |
| 4. Frontend | Built; full round works in Chrome against the real backend. **Still needs:** one Android phone, one iPhone, a laptop, and someone new finishing a round unaided |
| 5. Deploy, tune, submit | Not started |

## Day 1: 26 Dec 2026

### Setup
- Repo layout per BUILD.md §2 at `D:\DevOps\ActCoach` (`backend/`, `frontend/`, `data/` git-ignored).
- `backend/.venv` with Python 3.13 (uv). Installed `requirements-dev.txt` = runtime + scikit-learn + pytest + httpx + imageio-ffmpeg.
  All pinned versions from BUILD.md installed cleanly (sarvamai 0.1.52, opensmile 2.6.0, parselmouth 0.4.7, numpy 2.5.3, soundfile 0.14.0, scikit-learn 1.9.1).
- `.gitignore` covers `.env`, `data/`, all audio formats, `backend/model/emotion.json`, `node_modules`, `.next`, `.venv`.
- `backend/.env` holds the real Sarvam key (git-ignored, verified with `git check-ignore`). `.env.example` documents every variable.

### Files written (lead)
| File | Notes |
|---|---|
| `backend/engine.py` | BUILD.md §7 verbatim, plus `_find_ffmpeg()` (E1) |
| `backend/sarvam_api.py` | BUILD.md §4 verbatim, except scene `max_tokens` 4000 → 1500 (E3) |
| `backend/scripts/train_emotion.py` | BUILD.md §8 verbatim, for the teammate |
| `backend/scripts/try_take.py` | Phase 1 CLI: mic + take + language + dialogue → transcript, dials, emotion, score per probe style |
| `backend/model/README.md` | Placeholder + drop-in contract for `emotion.json` |
| `backend/prompts.py` | Skeleton with fixed signatures so backend + content agents could work in parallel |
| `backend/requirements*.txt` | runtime / train / dev |

### Live Sarvam check (BUILD.md said the client was never tested with a real key)
| Call | Result |
|---|---|
| Bulbul v4 Flash TTS, en-IN + ta-IN | ✅ works, 0.6–1.0 s, returns WAV |
| Saaras v4 STT, word timestamps, en-IN + ta-IN | ✅ works, 0.2–0.4 s, every word timed on TTS audio |
| Sarvam 105B scene with json_schema | ⚠️ works ~1–2 s, but sometimes loops on whitespace (E3) and ignores the language (E4). Both mitigated |
| `try_take.py` end-to-end (TTS mic line + TTS villain line) | ✅ 3.3 s for 2 STT calls + measuring. same_lines 1.00, 15/15 words timed |

Observed `reasoning_tokens=0` even with `reasoning_effort="low"`, so the scene call isn't actually reasoning.

### Parallel work started (subagents)
- **Backend agent:** `main.py`, `rounds.py`, tests (engine + API, Sarvam mocked), `Dockerfile`.
- **Content agent:** `prompts.py` bodies, `fallback_scenes.json` (3 scenes × en/ta/hi), template tips in 3 languages, `test_prompts.py`.
- **Frontend agent:** Next.js + TypeScript + Tailwind app in `frontend/` (mic check → scene → cue → record → results → retry).

### Contract additions beyond BUILD.md §5 (agreed across agents)
- Scene response also returns `language`.
- Extra error codes: `NEW_MIC_CHECK` 422 (baseline language ≠ scene language), `FILE_TOO_LARGE` 413, `BAD_REQUEST` 400.
- Mic-check lines are fixed per language (in `prompts.MIC_CHECK_LINES` and the frontend's `lib/lines.ts`).

## Pending / needs a person
- [ ] Phase 1 check with real acted takes on a phone (`try_take.py`). Angry must show clearly higher `strength` than sad.
- [ ] Teammate drops `backend/model/emotion.json` (see `backend/model/README.md`).
- [ ] Native speaker review of the Tamil and Hindi fallback scenes, mic-check lines and template tips.
- [ ] Decide: final product name, team list, Hindi in v1 or not.

## Day 2: 27 Dec 2026

### Content layer done (content agent)
- `prompts.py` filled in, signatures unchanged. System prompts are BUILD.md §6 verbatim; the user message adds the
  language + script (E4). `check_scene(raw, language)` = Pydantic + script check (≥60% of letters in Tamil/Devanagari).
- `fallback_scenes.json`: 9 scenes (3 × en/ta/hi). Scene 0 in every language is the **dying villain** (demo scene);
  `fallback_scene(lang, "villain")` returns it even if the LLM is down.
  - en: The Villain's Last Words · The Friend Who Sold You Out · The Winning Ticket
  - ta: வில்லனின் கடைசி வார்த்தைகள் · நம்பிக்கை துரோகம் · கனவு நனவானது (proud parent; no lottery in Tamil Nadu)
  - hi: खलनायक के आख़िरी शब्द · आख़िरी सीटी (railway farewell) · फ़ाइनल से पहले (cricket captain)
- `TEMPLATE_TIPS` / `TEMPLATE_PRAISE` for every bar × side in all three languages (fallback when the tips LLM fails).
- Partner lines are written for male voices, since every Bulbul voice in `VOICES` is male.

### Backend done (backend agent)
- `main.py`: routes per the contract, CORS from `ALLOWED_ORIGIN` (comma list), thread-safe scene store (2 h TTL, styles
  and cached cue never leave the server), rolling caps per IP/hour and per day on separate counters for takes, scenes
  and mic checks. Caps only count requests that are about to reach Sarvam.
- `rounds.py`: `run_mic_check`, `make_scene` (LLM → `repair_scene` → `check_scene`, retry once, fallback), `run_take`
  (BUILD.md §5 steps 1–9; tips and better take in parallel; temp dir always deleted).
- Extra behaviour: silence is reported as `NOT_ENOUGH_SPEECH` before the line-match check; NaN features →
  `NOT_ENOUGH_SPEECH`; `SERVER_ERROR` 500 in the same JSON shape (CORS headers kept); a too-large `Content-Length` is
  rejected before parsing; cue served with `Cache-Control: private, max-age=7200`.
- Tests: `test_engine.py` (23), `test_api.py` (46), `test_prompts.py` (64), `test_repair.py` (21) → **154 passed**.
  Includes real webm/opus and mp4/aac uploads through ffmpeg.
- `Dockerfile` (§12 verbatim) + `.dockerignore`. Not built yet: Docker isn't installed here.

### Lead: live quality fixes (see error.md E6–E8)
- `repair_scene`: live scene acceptance 3/9 → 6/9 (≈89% with one retry).
- Tips now get plain-words facts: fixed "Slow down on the word *with*" and English labels leaking into Tamil tips.
- Junk titles ("TCA-006") replaced by the character name.

### Live full round over HTTP (real key, TTS audio standing in for a person)
| Step | en-IN | ta-IN |
|---|---|---|
| `POST /api/mic-check` | 200, 0.5 s | 200, 0.4 s |
| `POST /api/scenes` (dying villain) | 200, 1.0–1.3 s, no `styles` in response | 200, 1.3–2.8 s |
| `GET /cue` | 200 wav, 0.4 s; cached 0.02 s | 200 wav, 0.4 s; cached 0.00 s |
| `POST /api/takes` | 200, 0.6 s, Delivery score 64–74, better take returned | 200, 0.6–0.7 s, 63, better take returned |
| bad `scene_id` | 404 `SCENE_EXPIRED` | 404 `SCENE_EXPIRED` |

### Frontend done (frontend agent)
- Next.js 16.5 (App Router, Turbopack), React 19.3, Tailwind 4.3. No extra dependencies.
- One page, state machine: language → mic check → mood → scene → cue → auto-record → analysing → results → try again / new scene.
- `lib/recorder.ts` uses the BUILD.md §9 mic settings exactly, for both mic check and take; 25 s auto-stop; uploads
  `take.webm` / `take.m4a`; releases the mic after each recording. Baseline + mic `deviceId` in localStorage per language.
- Results order per BUILD.md §9: score → "You played it as" → praise → tips → bars (words + colour) → Your take / Better take.
  Retry shows the change per bar and in total.
- Stage theme, phone-first (tested at 360 px), Noto Sans Tamil / Devanagari, focus rings, reduced-motion respected.
- `npm run lint`, `tsc --noEmit` and `npm run build` all clean.
- Note: the cue is fetched as soon as a scene shows (one TTS call per scene), and a health ping on load wakes a sleeping server.

### Integration: browser ↔ real backend ↔ real Sarvam (lead)
Chrome at phone size, mic replaced by a WebAudio stream playing Bulbul audio (a real person is still needed for acting).
| Step | Result |
|---|---|
| CORS preflight for `POST /api/scenes` | ✅ `access-control-allow-origin: http://localhost:3000` |
| Mic check (browser webm/opus → ffmpeg → Saaras) | ✅ baseline saved, moved on to the mood picker |
| "dying villain" scene from the live LLM | ✅ "The Last Stand", no styles sent to the browser |
| Cue → recording starts by itself when it ends → stop | ✅ "Your line!" state, countdown |
| Results | ✅ Delivery score 71, "You played it as: Resigned", praise, 2 tips, 5 bars, "Try a pause before “empire”" |
| Players | ✅ Your take 5.88 s; Better take 6.44 s (pause inserted before "empire") |
| Try again with a slowed (×0.8) take | ✅ change-per-bar shown; same total because both paces sit inside the style's "slower" range (0.71 vs 0.89, range 0.55–0.90) |
| Console errors | none |
- Tips fix after this round: E17. Tests: **154 passed**.

### Ready to commit
`git add -n .` → 54 files. No `.env`, no audio, no `node_modules`/`.venv`/`.next`, and the key appears nowhere but `backend/.env`.

### Frontend redesign: "On Set" (27 Dec, lead)
Cinematic look, same behaviour: the state machine, API calls, error paths and storage are unchanged.
- **Look:** a dark sound stage with a swaying tungsten key light, haze, vignette and film grain (`.atmos` layers in
  `layout.tsx`). Instrument Serif display type (Noto Serif Tamil/Devanagari for Indian scripts), JetBrains Mono labels,
  glass panels with layered shadows instead of borders, viewfinder corner marks.
- **Story of a take:** header slate changes by phase (The audition → Sound check → Casting → On set · Take 0N →
  Developing → Dailies · Take 0N). Film-leader countdown while a scene is written and while a take is analysed.
- **Screens:** masked headline reveal + language title cards; genre-tagged mood cards ("Surprise me" with a light sweep,
  your own mood as an "INT." slugline); sound-check line in a viewfinder; scene set as a screenplay page (amber + equaliser
  while the cue plays, tally-red + REC while recording); record deck with a dial ring, timecode and live waveform
  (`LiveWave.tsx`, Web Audio analyser on the open mic stream); results as dailies: count-up score with an anamorphic
  flare (`CountUp.tsx`), "You played it as", director's notes, exposure-meter bars, A/B players (`TakePlayer.tsx`, one plays
  at a time, handles webm's Infinity duration), "Take 0N+1" / "New scene".
- **Desktop (≥1024 px):** two-column compositions on a 72 rem container. Landing: headline + steps left, languages right.
  Casting: headline + Surprise me + write-your-own left, mood wall right. Sound check: instructions left, slate + deck right.
  Scene: screenplay left, sticky deck + call sheet (Cue / Action / Cut) right. Results: sticky score rail left, notes +
  readout right, A/B and actions full width. Phones keep one column with the deck stuck to the bottom.
- **Motion:** staggered blur-to-sharp reveals, ease-out-expo, only transform/opacity animated, press scale on buttons,
  tabular numbers on timers and scores. `prefers-reduced-motion` turns all of it off (static beam, no grain, no count-up).
- **Checked:** `tsc`, lint and `npm run build` clean. Full round in Chrome at 1920 px against the real backend and Sarvam
  (mic check → "dying villain" scene → cue → take → Delivery score 73 → Take 02 → 71 with "−2 since take 01" and per-bar
  changes), A/B players (one at a time, 3.1 s / 3.7 s), landing at 390 px in a phone-sized frame. No console errors.
  Bugs found and fixed on the way: E18–E21. Not yet seen on a real phone.

### Tips no longer invent feelings (27 Dec, lead) — E17
- Delivery mode measures no feeling, so the director's notes may not name one. Firmer prompt note → word check
  (English, Tamil, Hindi) → one retry → anything still naming a feeling becomes template wording.
- Live, same facts as the bad take: English feeling notes **6/6 → 0/8**; Tamil 0/4, Hindi 0/4; 0.2–0.7 s.
- Feeling talk still allowed where measured: a flat read ("Commit to the feeling") and, once `emotion.json` is in,
  when the emotion bar is the best bar or a miss.
- Backend tests: **174 passed**.

### PR #1 (FlemingJohn): emotion model pipeline reviewed and integrated (27 Dec, lead)
PR #1 "Redesign the app and add the emotion model pipeline" (187 files) holds three separate things. Taken onto branch
`integrate-emotion-model` as FlemingJohn's own commits (63, cherry-picked in order, each touches only its folder):
- **`ml/` pipeline:** pinned-version downloads with checksums and provenance → 16 kHz mono + silence trim (same
  settings as `train_emotion.py`) → 88 eGeMAPS features → drop the 17 recording-level ones → logistic regression with
  fit strength chosen on other speakers → leave-one-speaker-out evaluation (plus "sentence also new"), speaker
  bootstrap ranges → export in the exact `emotion.json` format. Plus a Gemini speech trial (offline, refuses billed
  projects, not used by the app).
- **Dataset credits** in `backend/model/README.md`, **`docs/DEPLOYMENT.md`** (checked against the code: env vars,
  Docker `PORT`, one worker, comma-separated origins; Node fixed to 22.18+), **`docs/architecture.png`**.

Left out: the 135 frontend commits (a blue-and-white redesign that replaces the "On Set" design; it builds, lints,
typechecks and keeps the same behaviour: mic settings, 25 s cap, mic-switch check, error codes, emotion bar), and the
banner, screenshots and README rewrite that show it (the results screenshot uses sample bars like 18/20 and 8/8).

**Checks:** `ml` tests 29 passed (Python 3.13, its pinned packages); backend 174 passed. Train/serve match: same
openSMILE 2.6.0 and 88 feature names in both environments; 5 real clips (English, Tamil) measured the pipeline's way
and the server's way (Saaras word times) give the same 71 model inputs, median difference 0%, worst 1.1%.

**Model status:** no `emotion.json` in the PR. Its first Hindi + Tamil model: 35.0% (Hindi, 8 speakers) and 33.6%
(Tamil, 22 speakers) average recall on unseen speakers, chance 20%, target 45%, so it stays off. To train: Hindi
(Kaggle, ~315 MB) downloads without an account; Tamil EmoTa is gated on Hugging Face (accept its terms, `hf auth
login`) and is non-commercial with no redistribution. Next idea from the PR: compare each take with the speaker's own
neutral read. Our mic check is that read, but the saved baseline keeps 6 features, not the 71 the model uses.

**Decisions (27 Dec):** keep the "On Set" frontend (the PR's redesign stays out); don't download or train yet; the
emotion model stays off until one reaches 45% on unseen speakers. First thing to try once data is in: compare each
take with the speaker's own mic-check read (the saved baseline must then keep all 71 model features). The
integration branch is not merged into `main` yet.
