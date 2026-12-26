"""Shared test helpers. Sarvam is never reached: every call is replaced, and an unmocked one fails loudly."""
import os, sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("SARVAM_API_KEY", "test-key-not-real")   # before sarvam_api is imported anywhere

import numpy as np, pytest, soundfile as sf
import engine, sarvam_api

SR = engine.SR
DIALOGUE = "You promised you would come back for me and you never did"
SCENE = {
    "title": "The empty platform", "character": "Meera",
    "setup": "Meera waited years for her brother. He finally returns, smiling, as if nothing happened.",
    "partner_line": "I'm back. Aren't you happy to see me?",
    "dialogue": DIALOGUE,
    "styles": [
        {"name": "bitter rage", "pitch": "higher", "pace": "faster", "pauses": "few", "loudness": "louder",
         "strength": "high", "pause_before_word": 10, "emotions": {"angry": .8, "happy": 0, "sad": .2, "fear": 0}},
        {"name": "quiet grief", "pitch": "lower", "pace": "slower", "pauses": "many", "loudness": "softer",
         "strength": "low", "pause_before_word": -1, "emotions": {"angry": 0, "happy": 0, "sad": .9, "fear": .1}},
    ],
}


def word_times(text: str, start: float = .3, dur: float = .3, gap: float = .08, pause_at: dict | None = None) -> list[dict]:
    """Fake Saaras word timings: one word every dur+gap seconds; pause_at={index: extra gap before that word}."""
    out, t = [], start
    for i, w in enumerate(text.split()):
        t += (pause_at or {}).get(i, 0)
        out.append({"text": w, "start": round(t, 3), "end": round(t + dur, 3)})
        t += dur + gap
    return out


def synth(path, words: list[dict], f0=(120, 200), amp=.3, tail=.4, seed=0) -> str:
    """Voice-like audio: 8 harmonics of a rising glide, voiced only inside each word (syllable-rate bursts)."""
    total = max(w["end"] for w in words if w["end"] is not None) + tail
    t = np.arange(int(total * SR)) / SR
    phase = 2 * np.pi * np.cumsum(np.linspace(*f0, len(t))) / SR
    x = sum(np.sin(k * phase) / k for k in range(1, 9))
    env = np.zeros_like(t)
    for w in words:
        if w["start"] is None or w["end"] is None:
            continue
        m = (t >= w["start"]) & (t < w["end"])
        env[m] = np.sin(np.pi * (t[m] - w["start"]) / (w["end"] - w["start"])) ** .5
    y = amp * x / np.abs(x).max() * env + 1e-3 * np.random.default_rng(seed).standard_normal(len(t))
    sf.write(str(path), np.clip(y, -1, 1).astype(np.float32), SR, subtype="PCM_16")
    return str(path)


@pytest.fixture(autouse=True)
def no_sarvam(monkeypatch):
    def unmocked(*a, **k):
        raise AssertionError("unmocked Sarvam call")
    for name in ("ask", "transcribe", "speak"):
        monkeypatch.setattr(sarvam_api, name, unmocked)


@pytest.fixture
def take_words():
    return word_times(DIALOGUE)


@pytest.fixture
def take_wav(tmp_path, take_words):
    return synth(tmp_path / "take.wav", take_words, f0=(150, 240), amp=.5)
