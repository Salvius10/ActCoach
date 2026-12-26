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
