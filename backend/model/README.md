# Emotion model

`emotion.json` is **not here**, so the app runs in **Delivery score** mode: five bars (pitch, pace, pauses, loudness,
strength), no emotion bar, total doubled to stay out of 100. `GET /api/health` reports `emotion_model: false`.

**How to make it:** the pipeline in [`ml/`](../../ml/README.md) downloads the Hindi and Tamil datasets below, prepares
them, trains and evaluates; [`docs/DEPLOYMENT.md`](../../docs/DEPLOYMENT.md) Part 3 has the steps.
`backend/scripts/train_emotion.py` trains the same kind of model from our own recordings (BUILD.md §8).

**Why it's off:** the first Hindi and Tamil model scored 35.0% and 33.6% average recall on speakers it never heard
(chance 20%), below the project's 45% target. Checked 27 Dec: features the pipeline trains on match what the server
measures on a take (71 columns, median difference 0%), and its export loads here unchanged, so a better model is a
drop-in.

## Drop-in contract

Put the trained file at `backend/model/emotion.json`. The server loads it at start-up (restart after copying).
It must be the JSON that `scripts/train_emotion.py` writes:

```json
{
  "features":  ["<eGeMAPSv02 functional names, loudness/equivalent/Flux columns dropped>"],
  "classes":   ["angry", "fear", "happy", "neutral", "sad"],
  "mean":      [/* one per feature */],
  "scale":     [/* one per feature */],
  "coef":      [[/* one row per class, one column per feature */]],
  "intercept": [/* one per class */]
}
```

- Class names must be exactly `angry`, `happy`, `sad`, `fear`, `neutral` (the scorer reads all five).
- Features are the **raw** openSMILE eGeMAPSv02 functionals of the speech span (no baseline subtraction).
- Train with: `python scripts/train_emotion.py ../data/clips model/emotion.json`
  (clips at `data/clips/<emotion>/<speaker>_<n>.wav`, 16 kHz mono).
- Target: at least 45% accuracy on unseen speakers (chance is 20%).

The file is git-ignored by default. Commit it only once every speaker has agreed.

## Dataset credits

The first Hindi and Tamil model in `ml/` was trained on the first two datasets below. The audio is not in this repo.
`ml/README.md` explains how to download it from the original sources.

| Dataset | Creators | Used for | Licence |
|---|---|---|---|
| [EmoTa: A Tamil Emotional Speech Dataset](https://huggingface.co/datasets/aaivu-labs/EmoTa) | Jubeerathan Thevakumar, Luxshan Thavarasa, Thanikan Sivatheepan, Sajeev Kugarajah, Uthayasanker Thayasivam | Training: 936 Tamil clips | EmoTa Academic-Commercial License 1.0 (CC BY-NC 4.0 with extra terms): non-commercial academic use, no redistribution |
| [Speech Emotion Recognition Hindi](https://www.kaggle.com/datasets/vishlb/speech-emotion-recognition-hindi) | Vishal Bhardwaj | Training: 1,999 Hindi clips | Database: [ODbL](https://opendatacommons.org/licenses/odbl/). Recordings: © original authors |
| [Indian Speech Emotion Recognition Dataset](https://www.kaggle.com/datasets/swastikatinkhede/multilingual-speech-dataset) | Swastika Tinkhede | Final test only: 200 Hindi clips | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

Changes made to the audio: converted to 16 kHz mono, silence trimmed, and emotions the app doesn't use left out.

EmoTa asks to be cited as:

```bibtex
@inproceedings{thevakumar2025emota,
  title={EmoTa: A Tamil Emotional Speech Dataset},
  author={Thevakumar, Jubeerathan and Thavarasa, Luxshan and Sivatheepan, Thanikan and Kugarajah, Sajeev and Thayasivam, Uthayasanker},
  booktitle={Proceedings of the First Workshop on Challenges in Processing South Asian Languages (CHiPSAL 2025)},
  pages={193--201},
  year={2025}
}
```
