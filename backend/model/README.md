# Emotion model (placeholder)

`emotion.json` is **not here yet**. A teammate is training it from our own recordings.

Until it arrives the app runs in **Delivery score** mode: five bars (pitch, pace, pauses, loudness, strength),
no emotion bar, total doubled to stay out of 100. `GET /api/health` reports `emotion_model: false`.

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
