<p align="center">
  <img src="docs/banner.png" alt="ActCoach, the voice acting coach" width="100%" />
</p>

# ActCoach

*Built for the Sarvam Year-End Hackathon.*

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

![How ActCoach works, from the browser to the score, tips and better take](docs/architecture.png)

No database, no logins. Scenes live in server memory for 2 hours; your baseline lives in your browser; audio is deleted after scoring.

## Run it locally

You need Python 3.13, [uv](https://docs.astral.sh/uv/), Node 22.18 or later and a Sarvam API key.
On Windows, ffmpeg is included in the packages below. On macOS or Linux, install ffmpeg and use `.venv/bin/` instead of `.venv/Scripts/`.

### Start the backend

**Step 1.** From the repo root, go to the backend folder:

```bash
cd backend
```

**Step 2.** Create a Python environment:

```bash
uv venv --python 3.13 .venv
```

**Step 3.** Install the packages:

```bash
uv pip install --python .venv -r requirements-dev.txt
```

**Step 4.** Create the settings file:

```bash
cp ../.env.example .env
```

**Step 5.** Open `backend/.env` and put your Sarvam key in this line:

```ini
SARVAM_API_KEY=your-sarvam-key-here
```

**Step 6.** Start the backend and leave this terminal open:

```bash
.venv/Scripts/python -m uvicorn main:app --port 8000 --workers 1
```

### Start the frontend

**Step 7.** Open a second terminal at the repo root and go to the frontend folder:

```bash
cd frontend
```

**Step 8.** Create the settings file:

```bash
cp .env.local.example .env.local
```

**Step 9.** Install the packages:

```bash
npm install
```

**Step 10.** Start the frontend:

```bash
npm run dev
```

**Step 11.** Open http://localhost:3000 and choose a language.

### Check it

Run these from the `backend` folder.

Run the tests (Sarvam is mocked):

```bash
.venv/Scripts/python -m pytest -q
```

Score a recording from the command line with the real key:

```bash
.venv/Scripts/python scripts/try_take.py mic.m4a take.m4a ta-IN "the dialogue exactly as written"
```

To put the app online, follow [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Emotion model

![How the emotion model is trained, from real voices to emotion.json](docs/ml-pipeline.png)

The model listens to how a line is said, not the words, and gives a mix of angry, happy, sad, fear and neutral.

| Language | Dataset | Speakers | Clips | Average recall on new speakers |
|---|---|---|---|---|
| Hindi | Bhardwaj | 8 | 1,999 | 35.0% |
| Tamil | EmoTa | 22 | 936 | 33.6% |

Guessing scores 20% and our target is 45%, so **the model is off in the live app for now**.

### How the pipeline works

1. **Download** (`ml/download/`): gets a fixed version of each dataset, checks the files and records their source and licence.
2. **Clean** (`ml/preprocess/`): converts every clip to 16 kHz mono and trims the silence at both ends. Duplicate clips and emotions the app doesn't use are left out, and the reason is recorded.
3. **Measure** (`ml/features/`): openSMILE turns each clip into 88 numbers describing pitch, loudness, voice quality and rhythm. The 17 that depend on recording volume are dropped before training, which leaves 71.
4. **Evaluate** (`ml/evaluate/`): each of the 30 speakers is held out in turn. A model trained on the other 29 guesses that speaker's emotions, so the scores are always for a voice it hasn't heard.
5. **Train** (`ml/train/`): the final logistic regression model learns from all 2,935 clips and is saved as `emotion.json`, a 12 KB file of plain numbers.

### How the app uses it

1. The backend loads `emotion.json` when it starts.
2. For each take, it measures the same 71 numbers with openSMILE.
3. The model turns them into five shares that add up to 1, for example 0.6 sad, 0.2 fear and 0.2 neutral.
4. The scorer compares that mix with the scene's target mix and gives up to 50 points for emotion. The more neutral the take sounds, the lower the total score.
5. If the file isn't there, the app skips this and shows the **Delivery score**.

### Turn on the trained model

**Step 1.** From the repo root, copy the model into the backend:

```bash
cp ml/trained_model/emotion.json backend/model/emotion.json
```

**Step 2.** In the backend terminal, press `Ctrl+C`, then start it again:

```bash
.venv/Scripts/python -m uvicorn main:app --port 8000 --workers 1
```

**Step 3.** Open http://localhost:8000/api/health. It should show:

```json
{"ok":true,"emotion_model":true}
```

### Train it yourself

You need Python 3.12 and a Hugging Face account that has accepted the [EmoTa terms](https://huggingface.co/datasets/aaivu-labs/EmoTa).

**Step 1.** From the repo root, go to the model folder:

```bash
cd ml
```

**Step 2.** Create a Python environment:

```bash
uv venv --python 3.12 .venv
```

**Step 3.** Install the packages:

```bash
uv pip install --python .venv -r requirements-dev.txt
```

**Step 4.** Sign in to Hugging Face:

```bash
.venv/Scripts/hf auth login
```

**Step 5.** Download the datasets:

```bash
.venv/Scripts/python -m download.run_download
```

**Step 6.** Clean the audio:

```bash
.venv/Scripts/python -m preprocess.run_preprocess
```

**Step 7.** Measure the voice features:

```bash
.venv/Scripts/python -m features.run_features
```

**Step 8.** Test the model on speakers it hasn't heard:

```bash
.venv/Scripts/python -m evaluate.run_evaluation
```

**Step 9.** Train the final model, which is saved as `ml/data/model/emotion.json`:

```bash
.venv/Scripts/python -m train.run_training
```

**Step 10.** Copy your new model into the backend, then restart the backend:

```bash
cp data/model/emotion.json ../backend/model/emotion.json
```

More detail: [`ml/README.md`](ml/README.md) for the pipeline, and [`backend/model/README.md`](backend/model/README.md) for the file format and dataset credits.

## Licences

openSMILE is non-commercial only; parselmouth is GPLv3. The trained emotion model is for non-commercial use only. Heads-up, not legal advice.
