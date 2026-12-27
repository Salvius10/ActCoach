# Deployment

How to run ActCoach on your computer, connect the emotion model to the backend and frontend, and put it online.

| Part | Runs on | Talks to |
|---|---|---|
| Frontend (`frontend/`) | Vercel | The backend, at `NEXT_PUBLIC_API_URL` |
| Backend (`backend/`) | One Docker container | Sarvam, using `SARVAM_API_KEY` |
| Emotion model (`backend/model/emotion.json`) | Inside the backend | Nothing |

The model is a 12 KB file, so it needs no GPU, separate server or extra ML library.

**Keep the model off in the public app for now.** On speakers it had never heard, it averaged 35.0% recall for Hindi and 33.6% for Tamil. Guessing gives 20%, and the target is 45%. The app works without it and shows "Delivery score" instead.

1. [Run the backend](#part-1-run-the-backend)
2. [Run the frontend](#part-2-run-the-frontend)
3. [Connect the emotion model](#part-3-connect-the-emotion-model)
4. [Put the backend online](#part-4-put-the-backend-online)
5. [Put the frontend online](#part-5-put-the-frontend-online)
6. [Connect the two and check](#part-6-connect-the-two-and-check)

## Part 1: Run the backend

You need Python 3.13, [uv](https://docs.astral.sh/uv/) and a Sarvam API key. The commands work in PowerShell and Git Bash. On macOS or Linux, use `.venv/bin/` instead of `.venv/Scripts/`.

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

**Step 5.** Open `backend/.env` and replace `your-sarvam-key-here` with your real key. Leave the other lines as they are:

```ini
SARVAM_API_KEY=your-sarvam-key-here
ALLOWED_ORIGIN=http://localhost:3000
ROUNDS_PER_VISITOR_HOUR=20
ROUNDS_PER_DAY=400
```

**Step 6.** Start the backend and leave this terminal open:

```bash
.venv/Scripts/python -m uvicorn main:app --port 8000 --workers 1
```

**Step 7.** Open http://localhost:8000/api/health. You should see:

```json
{"ok":true,"emotion_model":false}
```

## Part 2: Run the frontend

You need Node 22.18 or later (Next.js 16.5 and its tools ask for it).

**Step 1.** Open a second terminal at the repo root and go to the frontend folder:

```bash
cd frontend
```

**Step 2.** Install the packages:

```bash
npm install
```

**Step 3.** Create the settings file:

```bash
cp .env.local.example .env.local
```

**Step 4.** Check that `frontend/.env.local` has the backend's address:

```ini
NEXT_PUBLIC_API_URL=http://localhost:8000
```

**Step 5.** Start the frontend:

```bash
npm run dev
```

**Step 6.** Open http://localhost:3000 and choose a language.

## Part 3: Connect the emotion model

A trained copy is in [`ml/trained_model/emotion.json`](../ml/trained_model/emotion.json). To use it, run this from the repo root, then go to step 11:

```bash
cp ml/trained_model/emotion.json backend/model/emotion.json
```

To train it yourself instead, you need Python 3.12 and a Hugging Face account that has accepted the [EmoTa terms](https://huggingface.co/datasets/aaivu-labs/EmoTa).

### Create the model

**Step 1.** Open a third terminal at the repo root and go to the model folder:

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

**Step 8.** Score the model on speakers it hasn't heard:

```bash
.venv/Scripts/python -m evaluate.run_evaluation
```

**Step 9.** Train the final model. This creates `ml/data/model/emotion.json`:

```bash
.venv/Scripts/python -m train.run_training
```

### Connect it to the backend

**Step 10.** From the `ml` folder, copy the model into the backend:

```bash
cp data/model/emotion.json ../backend/model/emotion.json
```

**Step 11.** In the backend terminal, press `Ctrl+C`, then start it again:

```bash
.venv/Scripts/python -m uvicorn main:app --port 8000 --workers 1
```

**Step 12.** Open http://localhost:8000/api/health. It should now say `true`:

```json
{"ok":true,"emotion_model":true}
```

### Check it in the frontend

**Step 13.** Record a take at http://localhost:3000. The results should say "Performance score" and include an Emotion bar. The frontend needs no change or setting, because it shows whatever the backend returns:

| | Model off | Model on |
|---|---|---|
| `emotion_model` in `/api/health` | `false` | `true` |
| `score_name` in `/api/takes` | `Delivery score` | `Performance score` |
| `emotion` in `bars` | Missing | Up to 50 points |
| Results screen | Five bars | Six bars, including Emotion |

To turn the model off, delete `backend/model/emotion.json` and restart the backend.

### What happens when a user records a take

1. The frontend sends the recording to `POST /api/takes` with the scene ID and the mic-check result.
2. Sarvam transcribes the speech and times each word.
3. openSMILE measures the voice, and the model uses 71 of those measurements.
4. The model returns a share for each of angry, happy, sad, fear and neutral.
5. The backend compares the shares with the scene's target emotions. This is worth 50 of the 100 points, and a neutral read lowers the total.
6. The frontend shows the score name, total, bars and tips. The five shares stay in the backend.

## Part 4: Put the backend online

**Step 1.** From the repo root, build the container:

```bash
docker build -t actcoach-backend backend
```

**Step 2.** Stop the local backend if it's running, then start the container:

```bash
docker run --rm -p 8000:8000 --env-file backend/.env actcoach-backend
```

**Step 3.** Open http://localhost:8000/api/health and check that `ok` is `true`.

**Step 4.** Deploy it to any host that runs Docker. On Render, for example, create a **Web Service** from this repo, choose **Docker** and set **Root Directory** to `backend`.

**Step 5.** Add these settings on the host, then deploy:

| Backend setting | Required | Value online |
|---|---|---|
| `SARVAM_API_KEY` | Yes | Your Sarvam key. Never commit it |
| `ALLOWED_ORIGIN` | Yes | The frontend's address. Use `http://localhost:3000` until Part 6 |
| `ROUNDS_PER_VISITOR_HOUR` | No | Requests of each type allowed per visitor per hour, 20 by default |
| `ROUNDS_PER_DAY` | No | Requests of each type allowed per day in total, 400 by default |
| `PORT` | No | Leave it out unless the host asks for it. The default is 8000, and Render sets its own |

**Step 6.** Open `https://your-backend-address/api/health` and check that `ok` is `true`.

Run **one container only**. Scenes and usage limits are kept in memory, so a second copy wouldn't share them and a restart clears them.

**To include the model online,** copy `emotion.json` into `backend/model/` before step 1, push that image to a private registry and deploy the image. Git ignores `backend/model/emotion.json`, so a host that builds from GitHub won't turn the model on. The model was trained on EmoTa, which is licensed for non-commercial academic use, so check with the EmoTa team before using it in a public app.

## Part 5: Put the frontend online

You need the [Vercel CLI](https://vercel.com/docs/cli).

**Step 1.** From the repo root, go to the frontend folder:

```bash
cd frontend
```

**Step 2.** Sign in to Vercel:

```bash
vercel login
```

**Step 3.** Create or choose the Vercel project:

```bash
vercel link
```

**Step 4.** Add the backend's address. When asked for the value, enter its HTTPS address, such as `https://your-backend.onrender.com`:

```bash
vercel env add NEXT_PUBLIC_API_URL --environment production
```

**Step 5.** Deploy, then copy the address it prints:

```bash
vercel --prod
```

`NEXT_PUBLIC_API_URL` is read when the frontend is built, so repeat step 5 after changing it. If you import the repo on the Vercel website instead, set **Root Directory** to `frontend`.

## Part 6: Connect the two and check

**Step 1.** On the backend host, set `ALLOWED_ORIGIN` to the frontend's address, with no slash at the end. Separate several addresses with commas:

```ini
ALLOWED_ORIGIN=https://your-app.vercel.app
```

**Step 2.** Redeploy the backend.

**Step 3.** Open the frontend on a phone and finish one round: mic check, scene, recording and results.

## If something goes wrong

| Problem | Fix |
|---|---|
| Backend stops with `KeyError: 'SARVAM_API_KEY'` | The key is missing from the host's settings or `backend/.env` |
| Browser shows a CORS error | `ALLOWED_ORIGIN` must match the frontend address exactly, with no slash at the end |
| Frontend still calls `localhost:8000` | Set `NEXT_PUBLIC_API_URL`, then deploy the frontend again |
| Score says "Delivery score" with the model installed | Check that `backend/model/emotion.json` exists, then restart the backend or rebuild the image |
| Microphone is blocked | Browsers only allow it on HTTPS or `localhost` |
| First request is very slow | Free hosts sleep when idle. Open the app a few minutes before a demo |

## API

| Call | Sends | Returns |
|---|---|---|
| `GET /api/health` | Nothing | `ok`, `emotion_model` |
| `POST /api/mic-check` | Form: `audio`, `language` | `baseline`, `warnings` |
| `POST /api/scenes` | JSON: `language`, optional `mood` | `scene_id`, `language`, `title`, `setup`, `character`, `partner_line`, `dialogue` |
| `GET /api/scenes/{scene_id}/cue` | Nothing | Partner's line as WAV audio |
| `POST /api/takes` | Form: `audio`, `scene_id`, `baseline` (JSON text from the mic check) | `score_name`, `total`, `flat`, `style`, `bars`, `praise`, `tips`, `words`, `better_take`, `warnings` |

Languages are `en-IN`, `hi-IN` and `ta-IN`. Recordings can be up to 5 MB. Errors look like `{"error": "NOT_ENOUGH_SPEECH", "message": "..."}`.

## What has been tested

On 27 December 2026, on Windows:

- **Works:** installing and starting the backend, its settings, the backend tests, and scoring a take with the model on and off (with Sarvam replaced by a stand-in)
- **Not tested yet:** the Docker image, Render, Vercel, and a full round online

## Licences

openSMILE allows non-commercial use only, and parselmouth is GPLv3. Dataset credits are in [`backend/model/README.md`](../backend/model/README.md).
