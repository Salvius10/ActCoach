"""Phase 1 check: measure a mic check and a take with the REAL Sarvam key, print dials, emotion and score.

    python scripts/try_take.py mic.wav take.wav ta-IN "dialogue as written" [scene.json]

Any format ffmpeg reads works (wav, m4a, webm...). Without scene.json the take is scored against four probe
styles (angry, sad, happy, afraid), one per line, so you can see which way of acting it matched best.
PLAN.md Phase 1 check: angry has clearly higher `strength` than sad, and both differ from flat.
"""
import json, os, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.stdout.reconfigure(encoding="utf-8")       # Windows consoles default to cp1252 and choke on Tamil
from dotenv import load_dotenv
load_dotenv(ROOT / ".env")
import engine, sarvam_api

_p = lambda name, pitch, pace, pauses, loud, strength, emo: {
    "name": name, "pitch": pitch, "pace": pace, "pauses": pauses, "loudness": loud, "strength": strength,
    "pause_before_word": -1, "emotions": {"angry": 0, "happy": 0, "sad": 0, "fear": 0, **emo}}
PROBES = [_p("angry", "higher", "faster", "few", "louder", "high", {"angry": 1}),
          _p("sad", "lower", "slower", "many", "softer", "low", {"sad": 1}),
          _p("happy", "higher", "faster", "some", "louder", "medium", {"happy": 1}),
          _p("afraid", "higher", "faster", "some", "softer", "medium", {"fear": 1})]


def load(path: str, language: str, tmp: str) -> tuple[list[dict], dict, str]:
    wav = os.path.join(tmp, Path(path).stem + "_16k.wav")
    engine.to_wav(path, wav)
    words = sarvam_api.transcribe(wav, language)
    return words, engine.measure(wav, words), wav


def main() -> None:
    if len(sys.argv) < 5:
        sys.exit(__doc__)
    mic, take_file, language, dialogue = sys.argv[1:5]
    styles = json.loads(Path(sys.argv[5]).read_text(encoding="utf-8"))["styles"] if len(sys.argv) > 5 else PROBES
    with tempfile.TemporaryDirectory() as tmp:
        _, base, _ = load(mic, language, tmp)
        words, take, _ = load(take_file, language, tmp)
    print(f"transcript : {' '.join(w['text'] for w in words)}")
    print(f"same_lines : {engine.same_lines(dialogue, words):.2f}   (under 0.50 -> DIFFERENT_LINES)")
    print(f"timed words: {len(engine.timed(words))}/{len(words)}   rushed: {engine.rushed_words(words)}")
    print(f"clipped    : {take['clipped']}")
    print(f"mic check  : rate {base['rate']:.2f} letters/s, pause_share {base['pause_share']:.2f}")
    d = engine.dials(take, base)
    print("dials      : " + "  ".join(f"{k} {v:+.2f}" for k, v in d.items()))
    emo = engine.EmotionModel(str(ROOT / "model" / "emotion.json")).predict(take["features"])
    print(f"emotion    : {emo if emo else 'no model/emotion.json -> Delivery score mode'}")
    for s in styles:
        s = {**s, "pause_before_word": engine.spoken_index(dialogue, words, None if s["pause_before_word"] == -1 else s["pause_before_word"])}
        r = engine.score_style(s, d, emo, words)
        bars = "  ".join(f"{k} {b['got']:.1f}/{b['of']}{'' if b['side'] == 'ok' else ' ' + b['side']}" for k, b in r["bars"].items())
        print(f"  {r['total']:>3}  {r['style']:<16} flat={r['flat']}  {bars}")
    best = engine.score(styles, d, emo, words)
    print(f"best       : {best['style']} -> {best['total']}  ({'Performance' if emo else 'Delivery'} score)")


if __name__ == "__main__":
    main()
