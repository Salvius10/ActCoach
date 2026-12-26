import json, math
import numpy as np, pytest, soundfile as sf
import engine
from conftest import DIALOGUE, SCENE, synth, word_times


# in_range ---------------------------------------------------------------------------------------------------------

def test_in_range_inside():
    assert engine.in_range("pace", "normal", 1.0) == (1.0, "ok")
    assert engine.in_range("pitch", "higher", 2.0) == (1.0, "ok")          # edges count as inside


def test_in_range_just_outside():
    s, side = engine.in_range("pace", "normal", 1.2)                        # .05 over, tol .25
    assert side == "too_high" and s == pytest.approx(.8)
    s, side = engine.in_range("loudness", "softer", -16)                    # 1 dB under, tol 6
    assert side == "too_low" and s == pytest.approx(1 - 1 / 6)


def test_in_range_far_outside():
    assert engine.in_range("pace", "normal", 2.0) == (0.0, "too_high")
    assert engine.in_range("strength", "high", -3) == (0.0, "too_low")


# score ------------------------------------------------------------------------------------------------------------

D = {"pace": 1.3, "pauses": .05, "pitch": 4.0, "loudness": 6.0, "tension": .5, "melody": .2, "strength": 1.5}


def emo(neutral: float) -> dict:
    rest = (1 - neutral) / 4
    return {"angry": rest, "happy": rest, "sad": rest, "fear": rest, "neutral": neutral}


def test_score_lower_when_more_neutral():
    words = word_times(DIALOGUE)
    low, high = engine.score(SCENE["styles"], D, emo(.1), words), engine.score(SCENE["styles"], D, emo(.6), words)
    assert high["total"] < low["total"]
    assert "emotion" in low["bars"] and low["bars"]["emotion"]["of"] == 50


def test_score_flat_when_neutral_wins():
    r = engine.score(SCENE["styles"], D, {"angry": .1, "happy": .1, "sad": .1, "fear": .1, "neutral": .6}, [])
    assert r["flat"] is True


def test_score_without_model():
    r = engine.score(SCENE["styles"], D, None, word_times(DIALOGUE))
    assert "emotion" not in r["bars"] and r["flat"] is False
    assert set(r["bars"]) == {"pace", "pauses", "pitch", "loudness", "strength"}
    assert r["total"] == round(2 * sum(b["got"] for b in r["bars"].values()))
    assert r["style"] == "bitter rage"                                       # D fits the louder, faster style
    assert 0 <= r["total"] <= 100


# spoken_index -----------------------------------------------------------------------------------------------------

def W(*texts):
    return [{"text": t, "start": None, "end": None} for t in texts]


def test_spoken_index_repeated_words():
    # "no" said three times instead of twice; "said" (scripted 3) is spoken at 4
    assert engine.spoken_index("no no I said no", W("no", "no", "no", "I", "said", "no"), 3) == 4


def test_spoken_index_missing_word():
    words = W("I", "will", "forgive", "you")
    assert engine.spoken_index("I will never forgive you", words, 2) is None     # "never" not spoken
    assert engine.spoken_index("I will never forgive you", words, 3) == 2        # later words still line up


def test_spoken_index_none():
    assert engine.spoken_index(DIALOGUE, word_times(DIALOGUE), None) is None


def test_spoken_index_tamil():
    line = "நான் உன்னை ஒருபோதும் மன்னிக்க மாட்டேன்"
    assert engine.spoken_index(line, W("அ", *line.split()), 3) == 4              # a filler word first
    # vowel signs (category M) are kept, so a near spelling still matches by the fuzzy fallback
    assert engine.spoken_index(line, W("நான்", "உன்ன", "ஒருபோதும்", "மன்னிக்க", "மாட்டேன்"), 1) == 1


# same_lines -------------------------------------------------------------------------------------------------------

def test_same_lines_match():
    words = word_times("You promised, you would come back for me... and you never did!")
    assert engine.same_lines(DIALOGUE, words) > .95


def test_same_lines_unrelated():
    assert engine.same_lines(DIALOGUE, word_times("The weather is lovely today in the garden")) < .5


# measure ----------------------------------------------------------------------------------------------------------

def test_measure_not_enough_speech(tmp_path):
    words = [{"text": "hello", "start": .3, "end": .6}, {"text": "there", "start": None, "end": None},
             {"text": "x", "start": .9, "end": .9}]                       # only one timed word
    wav = synth(tmp_path / "a.wav", word_times("hello there friend"))
    with pytest.raises(ValueError, match="NOT_ENOUGH_SPEECH"):
        engine.measure(wav, words)


def test_measure_on_synthetic_voice(take_wav, take_words):
    m = engine.measure(take_wav, take_words)
    assert all(math.isfinite(m["features"][k]) for k in engine.SPREAD)
    assert m["rate"] > 0 and 0 <= m["pause_share"] <= 1 and m["clipped"] is False


def test_measure_counts_pauses(tmp_path):
    words = word_times(DIALOGUE, pause_at={6: .6})
    m = engine.measure(synth(tmp_path / "p.wav", words), words)
    assert m["pause_share"] > .1


def test_measure_clipped(tmp_path, take_words):
    assert engine.measure(synth(tmp_path / "c.wav", take_words, amp=3), take_words)["clipped"] is True


def test_dials_zero_against_itself(take_wav, take_words):
    m = engine.measure(take_wav, take_words)
    d = engine.dials(m, m)
    assert d["pace"] == pytest.approx(1) and d["pitch"] == pytest.approx(0) and d["strength"] == pytest.approx(0)


def test_dials_pitch_up(tmp_path, take_words):
    base = engine.measure(synth(tmp_path / "b.wav", take_words, f0=(110, 140)), take_words)
    high = engine.measure(synth(tmp_path / "h.wav", take_words, f0=(220, 280)), take_words)
    assert engine.dials(high, base)["pitch"] > 6                             # an octave is 12 semitones


# better_take ------------------------------------------------------------------------------------------------------

NO_EDIT = {"semitones": 0.0, "gain_db": 0.0, "stretch": 1.0, "pause_before_word": None}


def test_better_take_valid_wav(tmp_path, take_wav, take_words):
    out = tmp_path / "out.wav"
    engine.better_take(take_wav, take_words, {**NO_EDIT, "semitones": 2.0, "gain_db": 3.0, "stretch": 1.1}, str(out))
    info = sf.info(str(out))
    assert info.samplerate == engine.SR and info.channels == 1 and info.frames > 0 and info.subtype == "PCM_16"
    y, _ = sf.read(str(out))
    assert np.all(np.isfinite(y)) and np.abs(y).max() <= 1


def test_better_take_longer_with_pause(tmp_path, take_wav, take_words):
    plain, paused = tmp_path / "plain.wav", tmp_path / "paused.wav"
    engine.better_take(take_wav, take_words, NO_EDIT, str(plain))
    engine.better_take(take_wav, take_words, {**NO_EDIT, "pause_before_word": 10}, str(paused))
    gap = take_words[10]["start"] - take_words[9]["end"]                     # .08 s, so .42 s of silence is added
    added = (sf.info(str(paused)).frames - sf.info(str(plain)).frames) / engine.SR
    assert added == pytest.approx(.5 - gap, abs=.02)


def test_plan_edits_limits():
    e = engine.plan_edits(SCENE["styles"][1], D)                             # quiet grief vs a loud, fast take
    assert -3 <= e["semitones"] < 0 and -6 <= e["gain_db"] < 0 and 1 < e["stretch"] <= 1.25


# emotion model ----------------------------------------------------------------------------------------------------

def test_emotion_model_missing(tmp_path):
    assert engine.EmotionModel(str(tmp_path / "nope.json")).predict({}) is None


def test_emotion_model_json(tmp_path, take_wav, take_words):
    feats = list(engine.SPREAD)
    p = tmp_path / "emotion.json"
    p.write_text(json.dumps({"features": feats, "classes": engine.EMOTIONS, "mean": [0] * 6, "scale": [1] * 6,
                             "coef": [[.01 * (i + j) for j in range(6)] for i in range(5)], "intercept": [0] * 5}))
    out = engine.EmotionModel(str(p)).predict(engine.measure(take_wav, take_words)["features"])
    assert set(out) == set(engine.EMOTIONS) and sum(out.values()) == pytest.approx(1, abs=1e-3)
