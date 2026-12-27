# Emotion model pipeline

Prepares Hindi and Tamil emotional speech for the app's five emotions: angry, happy, sad, fear, neutral.

| Folder | Responsibility |
|---|---|
| `download/` | Fetch each dataset at a pinned version, check it and record its provenance |
| `preprocess/` | Convert to 16 kHz mono, trim silence, exclude unusable clips, write the manifest |
| `preprocess/clip_readers/` | Read speaker, emotion and recording details, one reader per dataset |
| `shared/` | Dataset catalogue, data models, paths and checksums used by every step |
| `tests/` | Tests, in the same folders as the code |
| `data/` | Audio and generated tables, ignored by git |

Feature extraction, training and evaluation will be added as `features/`, `train/` and `evaluate/`.

## Setup and use

Run everything from this folder, with Python 3.12.

```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
python -m download.run_download
python -m preprocess.run_preprocess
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
