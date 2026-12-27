# Voice Acting Coach

*Working title. Built for the Sarvam Year-End Hackathon.*

**Live app:** https://actcoach.vercel.app

Get a short scene, hear the other character's line, act your line into the mic, and find out how well your voice
carried it, with a score out of 100, six bars, one thing you did well and up to two tips. Then hear **your own take,
corrected** (pitch, pace, pauses and loudness nudged toward a valid way to act it).

Tamil and English first, then Hindi. Same code for all three.

## The idea

There's no single correct way to say a line, so **no LLM ever scores you**.

1. Sarvam 105B writes the scene **and** 2–3 different valid ways to act it (say "bitter rage" and "quiet heartbreak"),
   using fixed labels like `pace: slower`.
2. Plain code measures your voice against your own mic check and compares it with every valid way. The best match is your score.
3. The LLM only turns the measured misses into friendly tips.

| Bar | Points | Source |
|---|---|---|
| Emotion | 50 | small logistic-regression model on openSMILE features, vs the scene's target mix |
| Pitch, pace, pauses, loudness, strength | 10 each | formulas, vs your mic check |

Without the emotion model the app still runs and shows a **Delivery score** (five bars).

## Sarvam products used

| Product | Where |
|---|---|
| **Sarvam 105B** | writes scenes + hidden acting styles; words the tips |
| **Saaras v4** | verbatim transcription with word timestamps: they mark speech, pace, pauses and the "pause before this word" check |
| **Bulbul v4 Flash** | speaks the partner character's cue line |

## How it works

```
Browser (Next.js)  ──audio──▶  FastAPI
                               ffmpeg → 16 kHz mono
                               Saaras v4 → word times
                               openSMILE + Praat → dials (vs your mic check)
                               emotion model → mix  (optional)
                               scorer → best-matching style
                               ├─ Sarvam 105B → tips      ┐ in parallel
                               └─ Praat resynthesis → better take ┘
```

No database, no logins. Scenes live in server memory for 2 hours; your baseline lives in your browser; audio is deleted after scoring.

## Run it locally

Requirements: Python 3.13, Node 22, a Sarvam API key. ffmpeg on PATH (on Windows dev, `imageio-ffmpeg` from `requirements-dev.txt` is used automatically).

```bash
# backend
cd backend
uv venv --python 3.13 .venv            # or: python -m venv .venv
uv pip install --python .venv -r requirements-dev.txt
cp ../.env.example .env                # then put your SARVAM_API_KEY in it
.venv/Scripts/python -m uvicorn main:app --port 8000 --workers 1   # (bin/python on macOS/Linux)

# frontend
cd frontend
cp .env.local.example .env.local
npm install
npm run dev                            # http://localhost:3000
```

Tests (Sarvam is mocked): `cd backend && .venv/Scripts/python -m pytest -q`

Try a take from the command line with the real key:

```bash
python scripts/try_take.py mic.m4a take.m4a ta-IN "the dialogue exactly as written"
```

## Emotion model

`backend/model/emotion.json` is trained from our own recordings with `backend/scripts/train_emotion.py`.
See `backend/model/README.md` for the format and how to train it. It isn't committed: it needs every speaker's consent.

## Licences

openSMILE is non-commercial only; parselmouth is GPLv3. Heads-up, not legal advice.
