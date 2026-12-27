# Emotion model pipeline

Trains and evaluates a Hindi and Tamil speech emotion model for the app's five emotions: angry, happy, sad, fear, neutral.

| Folder | Responsibility |
|---|---|
| `download/` | Fetch each dataset at a pinned version, check it and record its provenance |
| `preprocess/` | Convert to 16 kHz mono, trim silence, exclude unusable clips, write the manifest |
| `preprocess/clip_readers/` | Read speaker, emotion and recording details, one reader per dataset |
| `features/` | Measure 88 openSMILE voice features (eGeMAPSv02) for every training clip |
| `train/` | Choose the fit strength, train logistic regression and export it as JSON |
| `evaluate/` | Score the model on speakers it never heard |
| `shared/` | Dataset catalogue, data models, paths, checksums and metrics used by several steps |
| `tests/` | Tests, in the same folders as the code |
| `data/` | Audio and generated tables, ignored by git |

## Setup and use

Run everything from this folder, with Python 3.12.

```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
python -m download.run_download
python -m preprocess.run_preprocess
python -m features.run_features
python -m evaluate.run_evaluation
python -m train.run_training
pytest
```

EmoTa needs its terms accepted on its [dataset page](https://huggingface.co/datasets/aaivu-labs/EmoTa), then `hf auth login`.
To fetch one dataset, add its name: `python -m download.run_download tamil_emota`.

## Datasets

| Name | Language | Use | Licence |
|---|---|---|---|
| [`hindi_bhardwaj`](https://www.kaggle.com/datasets/vishlb/speech-emotion-recognition-hindi) | Hindi | Training | Open Database Licence; recordings stay copyright of the original authors |
| [`hindi_tinkhede`](https://www.kaggle.com/datasets/swastikatinkhede/multilingual-speech-dataset) | Hindi part only, no fear | External test, never training | CC BY 4.0 |
| [`tamil_emota`](https://huggingface.co/datasets/aaivu-labs/EmoTa) | Sri Lankan Tamil | Training | Non-commercial academic use, no redistribution |

Never commit or share anything in `data/`. The Bhardwaj archive also holds speakers' personal details, so only its audio is extracted.

## Outputs

- `data/raw/<dataset>/provenance.json`: source, version, licence and date
- `data/processed/<dataset>/<emotion>/<speaker>_<recording>.wav`: prepared clips
- `data/processed/manifest.csv`: every prepared clip, with checksums and its source file
- `data/processed/excluded.csv`: every excluded clip, with the reason
- `data/features/acoustic_features.csv`: voice features of every training clip
- `data/evaluation/report.json` and `predictions.csv`: scores and every held-out prediction
- `data/model/emotion.json`: trained model, in the format described in `backend/model/README.md`
- `trained_model/emotion.json`: the committed copy from 27 December 2026, for non-commercial use only. Dataset credits are in `backend/model/README.md`

## Evaluation

Each of the 30 training speakers is held out in turn. The model and its fit strength are chosen using only the other speakers.
A second score also removes the held-out sentence from training. Average recall counts every emotion equally, and guessing scores 20%.
The 95% range comes from resampling speakers.

Results from real recordings only, 27 December 2026:

| Language | Speakers | Average recall | 95% range | Sentence also new |
|---|---|---|---|---|
| Hindi | 8 | 35.0% | 29.8% to 40.4% | 33.9% |
| Tamil | 22 | 33.6% | 27.2% to 39.6% | 34.0% |

This is below the project's 45% target, so the model isn't ready for the app.
Only 11 Tamil speakers recorded fear. `hindi_tinkhede` is kept for one final test and hasn't been used.
