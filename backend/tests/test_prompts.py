"""prompts.py: scene prompt and checks, fallback scenes, tip facts, tip checks and template tips.
Self-contained: needs no conftest helpers and never imports sarvam_api."""
import copy, json, sys, unicodedata
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import engine, prompts  # noqa: E402

LANGS = ["en-IN", "ta-IN", "hi-IN"]
BARS = ["pitch", "pace", "pauses", "loudness", "strength"]
SCENE_KEYS = ["title", "setup", "character", "partner_line", "dialogue", "styles"]
STYLE_KEYS = ["name", "pitch", "pace", "pauses", "loudness", "strength", "pause_before_word", "emotions"]
EMO_KEYS = ["angry", "happy", "sad", "fear"]
FALLBACKS = json.loads(prompts.FALLBACK_PATH.read_text(encoding="utf-8"))
ALL_SCENES = [(lang, i, s) for lang in LANGS for i, s in enumerate(FALLBACKS[lang])]


def has_number(text: str) -> bool:
    return any(unicodedata.category(c)[0] == "N" for c in text)


def good_scene(**over) -> dict:
    s = {
        "title": "The last train", "character": "A tired soldier",
        "setup": "You are a soldier coming home after a long war. Your sister did not come to the station.",
        "partner_line": "She said she would wait for you.",
        "dialogue": "I walked every road home thinking of her face and now nobody is here to meet me",
        "styles": [
            {"name": "bitter rage", "pitch": "higher", "pace": "faster", "pauses": "few", "loudness": "louder",
             "strength": "high", "pause_before_word": 11, "emotions": {"angry": 2, "happy": 0, "sad": 2, "fear": 0}},
            {"name": "quiet heartbreak", "pitch": "lower", "pace": "slower", "pauses": "many", "loudness": "softer",
             "strength": "low", "pause_before_word": -1, "emotions": {"angry": 0, "happy": 0, "sad": .9, "fear": .1}},
        ],
    }
    s.update(over)
    return s


def with_style(**over) -> dict:
    s = good_scene()
    s["styles"][0].update(over)
    return s


# ---------------------------------------------------------------- fallback_scenes.json

def test_fallback_file_shape():
    assert sorted(FALLBACKS) == sorted(LANGS)
    for lang in LANGS:
        assert len(FALLBACKS[lang]) == 3
        assert len(prompts.FALLBACK_MOODS[lang]) == 3
        for s in FALLBACKS[lang]:
            assert list(s) == SCENE_KEYS
            for st in s["styles"]:
                assert list(st) == STYLE_KEYS and list(st["emotions"]) == EMO_KEYS


@pytest.mark.parametrize("lang,i,scene", ALL_SCENES, ids=[f"{l}-{i}" for l, i, _ in ALL_SCENES])
def test_fallback_scene_follows_prompt_rules(lang, i, scene):
    out = prompts.check_scene(copy.deepcopy(scene), lang)
    assert out["dialogue"] == scene["dialogue"] and len(out["styles"]) == len(scene["styles"])
    assert len(scene["setup"].split()) <= 30
    assert len(scene["partner_line"].split()) <= 15
    n = len(scene["dialogue"].split())
    assert 12 <= n <= 30
    for k in ("title", "setup", "character", "partner_line", "dialogue"):
        assert scene[k].strip() and not has_number(scene[k])
    names = [st["name"] for st in scene["styles"]]
    assert len(set(names)) == len(names) and 2 <= len(names) <= 3
    for st in scene["styles"]:
        assert st["name"].isascii() and "whisper" not in st["name"].lower()
        e = st["emotions"]
        assert sum(e.values()) == pytest.approx(1)
        assert sum(v > 0 for v in e.values()) <= 2
        p = st["pause_before_word"]
        assert p == -1 or 1 <= p < n


def test_every_language_has_a_dying_villain():
    for lang in LANGS:
        assert prompts.FALLBACK_MOODS[lang][0] == "dying villain"
        assert prompts.fallback_scene(lang, "dying villain") == prompts.check_scene(FALLBACKS[lang][0], lang)
        assert prompts.fallback_scene(lang, "Villain") == prompts.fallback_scene(lang, "dying villain")


def test_fallback_scene_is_a_valid_deep_copy():
    for lang in LANGS:
        for _ in range(10):
            s = prompts.fallback_scene(lang)
            assert s in [prompts.check_scene(x, lang) for x in FALLBACKS[lang]]
            s["styles"][0]["emotions"]["angry"] = 99
            s["dialogue"] = "changed"
        assert all(x["dialogue"] != "changed" for x in prompts._fallbacks()[lang])
    assert prompts.fallback_scene("en-IN", "some mood nobody wrote") in \
        [prompts.check_scene(x) for x in FALLBACKS["en-IN"]]


def test_fallback_scene_unknown_language():
    with pytest.raises(ValueError):
        prompts.fallback_scene("fr-FR")


# ---------------------------------------------------------------- scene_messages

def test_scene_messages_fills_language_and_mood():
    system, user = prompts.scene_messages("ta-IN", "dying villain")
    assert system == prompts.SCENE_SYSTEM.replace("{language_name}", "Tamil")
    assert "Write everything the user sees in Tamil, in its own script." in system and "{" not in system
    assert user.startswith("Mood: dying villain\n")
    assert "Language: Tamil." in user and "Tamil script (தமிழ்)" in user and "Do not write them in English." in user
    _, user = prompts.scene_messages("hi-IN", "proud parent")
    assert "Devanagari script (हिन्दी)" in user


def test_scene_messages_random_mood_and_bad_language():
    assert len(prompts.MOODS) >= 15 and len(set(prompts.MOODS)) == len(prompts.MOODS)
    assert all(not has_number(m) for m in prompts.MOODS)
    for _ in range(20):
        system, user = prompts.scene_messages("en-IN", None)
        mood = user.split("\n")[0].removeprefix("Mood: ")
        assert mood in prompts.MOODS and "English" in system
    _, user = prompts.scene_messages("en-IN", "  lost \n traveller  ")
    assert user.startswith("Mood: lost traveller\n")
    with pytest.raises(ValueError):
        prompts.scene_messages("xx-IN", None)


# ---------------------------------------------------------------- check_scene

def test_check_scene_normalises_weights_and_shape():
    raw = good_scene(extra="dropped")
    raw["styles"][0]["emotions"]["neutral"] = 5
    out = prompts.check_scene(raw)
    assert list(out) == SCENE_KEYS and list(out["styles"][0]) == STYLE_KEYS
    assert out["styles"][0]["emotions"] == {"angry": .5, "happy": 0, "sad": .5, "fear": 0}
    assert out["styles"][1]["emotions"] == pytest.approx({"angry": 0, "happy": 0, "sad": .9, "fear": .1})
    assert out["styles"][1]["pause_before_word"] == -1
    assert raw["styles"][0]["emotions"]["angry"] == 2          # input left alone


def test_check_scene_pause_index():
    n = len(good_scene()["dialogue"].split())
    assert prompts.check_scene(with_style(pause_before_word=1))
    assert prompts.check_scene(with_style(pause_before_word=n - 1))
    for bad in (0, n, n + 5, -2, 2.5, True, "x"):
        with pytest.raises(ValueError):
            prompts.check_scene(with_style(pause_before_word=bad))


def test_check_scene_style_count():
    s = good_scene()
    for styles in ([], s["styles"][:1], s["styles"] * 2):
        with pytest.raises(ValueError):
            prompts.check_scene(good_scene(styles=copy.deepcopy(styles)))
    assert len(prompts.check_scene(good_scene(styles=copy.deepcopy(s["styles"] + s["styles"][:1])))["styles"]) == 3


@pytest.mark.parametrize("dialogue", [
    "I waited 20 years for you to come home and you never did",
    "मैंने तुम्हारा १० साल इंतज़ार किया और तुम कभी नहीं आए",
    "நான் உனக்காக ௧௦ வருடம் காத்திருந்தேன் நீ வரவே இல்லை",
])
def test_check_scene_rejects_digits(dialogue):
    with pytest.raises(ValueError):
        prompts.check_scene(good_scene(dialogue=dialogue))


@pytest.mark.parametrize("emotions", [
    {"angry": -.2, "happy": 0, "sad": 1.2, "fear": 0},
    {"angry": 0, "happy": 0, "sad": 0, "fear": 0},
    {"angry": 1, "happy": 0, "sad": 0},
    {"angry": float("nan"), "happy": 0, "sad": 1, "fear": 0},
    {"angry": True, "happy": 0, "sad": 1, "fear": 0},
])
def test_check_scene_rejects_bad_weights(emotions):
    with pytest.raises(ValueError):
        prompts.check_scene(with_style(emotions=emotions))


@pytest.mark.parametrize("change", [
    {"pitch": "very high"}, {"pace": "slow"}, {"pauses": None}, {"loudness": "whisper"}, {"strength": 3},
    {"name": ""}, {"name": "S1"}, {"name": "s12"}, {"name": "ab"},
])
def test_check_scene_rejects_bad_style(change):
    with pytest.raises(ValueError):
        prompts.check_scene(with_style(**change))


def test_check_scene_rejects_bad_fields():
    for over in ({"dialogue": "   "}, {"title": ""}, {"setup": None}, {"partner_line": 5},
                 {"dialogue": "Too short to act here"}):
        with pytest.raises(ValueError):
            prompts.check_scene(good_scene(**over))
    missing = good_scene()
    del missing["character"]
    for raw in (missing, None, "scene", [good_scene()]):
        with pytest.raises(ValueError):
            prompts.check_scene(raw)
    six = with_style(pause_before_word=3)
    six["dialogue"] = "Six words is the hard floor"
    assert prompts.check_scene(six)                                                # 6 words: allowed
    assert prompts.check_scene(with_style(pitch=" Higher "))["styles"][0]["pitch"] == "higher"


def test_check_scene_script():
    ta = copy.deepcopy(FALLBACKS["ta-IN"][0])
    hi = copy.deepcopy(FALLBACKS["hi-IN"][0])
    assert prompts.check_scene(ta, "ta-IN") and prompts.check_scene(hi, "hi-IN")
    english = good_scene()
    for lang in ("ta-IN", "hi-IN"):
        with pytest.raises(ValueError):
            prompts.check_scene(english, lang)                 # live bug: Tamil request answered in English
    with pytest.raises(ValueError):
        prompts.check_scene(ta, "hi-IN")                       # wrong script
    with pytest.raises(ValueError):
        prompts.check_scene(hi, "ta-IN")
    assert prompts.check_scene(english, "en-IN") and prompts.check_scene(english)
    assert prompts.check_scene(ta)                             # no language: no script check
    mixed = copy.deepcopy(ta)
    mixed["title"] = "Title"                                   # a little English is fine
    assert prompts.check_scene(mixed, "ta-IN")
    mixed["setup"] = english["setup"] * 3                      # mostly English is not
    with pytest.raises(ValueError):
        prompts.check_scene(mixed, "ta-IN")
    with pytest.raises(ValueError):
        prompts.check_scene(english, "fr-FR")


# ---------------------------------------------------------------- tip_facts

def bars(**got) -> dict:
    of = {"emotion": 50}
    return {k: {"got": g, "of": of.get(k, 10), "side": side} for k, (g, side) in got.items()}


def result(b, flat=False):
    return {"style": "bitter rage", "total": 63, "flat": flat, "bars": b}


def test_tip_facts_best_bar_and_misses():
    b = bars(pace=(4.0, "too_high"), pauses=(9.6, "too_low"), pitch=(10.0, "ok"), loudness=(9.0, "too_low"),
             strength=(7.0, "too_low"), emotion=(20.0, "too_low"))
    scene = FALLBACKS["en-IN"][1]
    f = prompts.tip_facts(scene, result(b), [])
    assert list(f) == ["setup", "dialogue", "style", "flat", "best_bar", "misses", "missed_word", "rushed_words"]
    assert f["setup"] == scene["setup"] and f["dialogue"] == scene["dialogue"] and f["style"] == "bitter rage"
    assert f["best_bar"] == {"bar": "pitch", "side": "ok"}
    assert f["misses"] == [{"bar": "pace", "side": "too_high"}, {"bar": "emotion", "side": "too_low"}]
    assert f["flat"] is False and f["missed_word"] is None and f["rushed_words"] == []


def test_tip_facts_threshold_and_no_numbers():
    b = bars(pace=(9.6, "too_high"), pauses=(10.0, "ok"), pitch=(9.0, "too_low"), loudness=(10.0, "ok"),
             strength=(10.0, "ok"))
    f = prompts.tip_facts(FALLBACKS["en-IN"][0], result(b, flat=True), [])
    assert f["misses"] == [{"bar": "pitch", "side": "too_low"}]   # pace lost only 4%: not a miss
    assert f["flat"] is True and "total" not in f

    def walk(x):
        if isinstance(x, dict):
            assert "got" not in x and "of" not in x and "total" not in x
            [walk(v) for v in x.values()]
        elif isinstance(x, list):
            [walk(v) for v in x]
        else:
            assert x is None or isinstance(x, (str, bool)), x
    walk(f)
    assert "63" not in json.dumps(f)


def test_tip_facts_missed_and_rushed_words():
    words = [{"text": "remember", "start": 0.0, "end": 1.0}, {"text": "every", "start": 1.1, "end": 1.7},
             {"text": "forgive,", "start": 1.8, "end": 2.1}, {"text": "close", "start": 2.2, "end": 2.8},
             {"text": "me", "start": None, "end": None}]
    assert engine.rushed_words(words) == ["forgive,"]
    b = bars(pace=(10.0, "ok"), pauses=(5.0, "ok"), pitch=(10.0, "ok"), loudness=(10.0, "ok"), strength=(10.0, "ok"))
    b["pauses"]["missed_word"] = "“remember”"
    f = prompts.tip_facts(FALLBACKS["en-IN"][0], result(b), words)
    assert f["missed_word"] == "remember" and f["rushed_words"] == ["forgive"]
    assert f["misses"] == [{"bar": "pauses", "side": "ok"}]
    b["pauses"]["missed_word"] = "20"                               # a digit can't be named in a tip
    assert prompts.tip_facts(FALLBACKS["en-IN"][0], result(b), words)["missed_word"] is None


def test_tip_facts_from_real_engine_score():
    scene = prompts.check_scene(FALLBACKS["en-IN"][0], "en-IN")
    words = [{"text": w, "start": i * .4, "end": i * .4 + .35} for i, w in enumerate(scene["dialogue"].split())]
    d = {"pace": 1.4, "pauses": .02, "pitch": 0.0, "loudness": 0.0, "tension": 0.0, "melody": 0.0, "strength": 0.0}
    emo = {"angry": .1, "happy": .1, "sad": .1, "fear": .1, "neutral": .6}
    r = engine.score(scene["styles"], d, emo, words)
    f = prompts.tip_facts(scene, r, words)
    assert f["flat"] is True and f["style"] in [s["name"] for s in scene["styles"]]
    assert 1 <= len(f["misses"]) <= 2 and f["best_bar"]["bar"] not in [m["bar"] for m in f["misses"]]
    tips = prompts.template_tips(f, "en-IN")
    assert prompts.check_tips(tips) == tips and tips["tips"][0] == prompts.TEMPLATE_TIPS["en-IN"]["flat"]


# ---------------------------------------------------------------- tips_messages / check_tips

def test_tips_messages():
    facts = {"setup": "ஒரு காட்சி", "flat": False, "misses": [{"bar": "pace", "side": "too_high"}]}
    system, user = prompts.tips_messages("ta-IN", facts)
    assert system == prompts.TIPS_SYSTEM.replace("{language_name}", "Tamil") and "Write in Tamil." in system
    view, note = user.split("\n", 1)                 # plain-words view of the facts, then a language note
    view = json.loads(view)
    assert view["setup"] == "ஒரு காட்சி" and view["biggest_misses"] == ["spoke too fast"]
    assert "pace" not in json.dumps(view["biggest_misses"]) and "Tamil script" in note
    full = {"setup": "s", "dialogue": "d", "style": "bitter rage", "flat": True, "best_bar": {"bar": "pitch", "side": "ok"},
            "misses": [{"bar": "pauses", "side": "ok"}, {"bar": "emotion", "side": "too_low"}],
            "missed_word": "forgive", "rushed_words": ["never"]}
    v = json.loads(prompts.tips_messages("en-IN", full)[1].split("\n", 1)[0])
    assert v["played_as"] == "bitter rage" and v["strongest"] == "pitch was right" and v["flat"] is True
    assert v["should_pause_just_before_word"] == "forgive" and v["words_said_too_fast"] == ["never"]
    assert len(v["biggest_misses"]) == 2
    with pytest.raises(ValueError):
        prompts.tips_messages("xx", facts)


def test_check_tips_trims_and_strips():
    out = prompts.check_tips({"praise": " Lovely pauses. ", "tips": [" Slow down. ", "", "Lift it.", "Third."]})
    assert out == {"praise": "Lovely pauses.", "tips": ["Slow down.", "Lift it."]}
    assert prompts.check_tips({"praise": "Good.", "tips": ["One tip only."]})["tips"] == ["One tip only."]


@pytest.mark.parametrize("raw", [
    {"praise": "", "tips": ["Slow down."]},
    {"praise": "   ", "tips": ["Slow down."]},
    {"praise": "Good.", "tips": []},
    {"praise": "Good.", "tips": ["  ", ""]},
    {"praise": "Good.", "tips": "Slow down."},
    {"praise": "Good.", "tips": [3]},
    {"praise": "Good.", "tips": None},
    {"tips": ["Slow down."]},
    {"praise": "You scored 72 today.", "tips": ["Slow down."]},
    {"praise": "Good.", "tips": ["Pause for 2 seconds."]},
    {"praise": "Good.", "tips": ["Slow down.", "आवाज़ ३ गुना करें"]},
    None, "tips",
])
def test_check_tips_rejects(raw):
    with pytest.raises(ValueError):
        prompts.check_tips(raw)


# ---------------------------------------------------------------- feeling words (E17)

DELIVERY = {"flat": False, "best_bar": {"bar": "pace", "side": "ok"}, "misses": [{"bar": "pitch", "side": "too_high"}],
            "missed_word": "final", "rushed_words": ["hate"]}


@pytest.mark.parametrize("text, found", [
    # Live replies, 27 Dec: the fact is right, the feeling is invented.
    ("Add more pauses so the sadness isn't clear yet.", ["sadness"]),
    ("Lower your pitch so the defeat comes through clearly.", ["defeat"]),
    ("Commit fully to the feeling next time.", ["feeling"]),
    ("Drop your pitch before final to ground the regret.", ["regret"]),
    ("उदासी और ग़ुस्सा दिखाइए।", ["उदासी", "गुस्सा"]),            # nukta-free match
    ("உங்கள் சோகம் இன்னும் தெளிவாக வரவில்லை.", ["சோகம்"]),          # Tamil vowel sign survives normalising
    ("கோபத்தைக் காட்டுங்கள்.", ["கோபத்தைக்"]),                      # word start, any suffix
    # Clean: delivery words, quoted and fact words, look-alikes.
    ("Drop your voice lower and pause just before final.", []),
    ("Speak with more force and intensity.", []),
    ("Lovely pacing, it felt natural. Let it happen.", []),
    ("Don't rush 'hate'. Don't rush hate either.", []),            # quoted / a rushed word from the transcript
    ("प्रभाव के लिए 'आख़िरी' से पहले रुकें।", []),                    # प्रभाव contains भाव, but not at the start
    ("அடுத்த முறை குரலைத் தாழ்த்திப் பேசுங்கள்.", []),
])
def test_feeling_words(text, found):
    assert prompts.feeling_words([text], DELIVERY) == found


def test_feeling_words_never_in_templates_that_measure_no_feeling():
    for lang in prompts.LANGUAGE_NAMES:
        texts = [v for k, v in prompts.TEMPLATE_TIPS[lang].items() if k not in ("flat", "emotion/too_low")]
        texts += [v for k, v in prompts.TEMPLATE_PRAISE[lang].items() if k != "emotion"]
        assert [(t, prompts.feeling_words([t])) for t in texts if prompts.feeling_words([t])] == []


def test_feelings_allowed_only_when_measured():
    assert not prompts.feelings_allowed(DELIVERY) and not prompts.feelings_allowed({})
    assert prompts.feelings_allowed({**DELIVERY, "flat": True})
    assert prompts.feelings_allowed({**DELIVERY, "misses": [{"bar": "emotion", "side": "too_low"}]})
    assert prompts.feelings_allowed({**DELIVERY, "best_bar": {"bar": "emotion", "side": "ok"}})


def test_check_tips_rejects_feelings_only_when_not_measured():
    raw = {"praise": "Good pace.", "tips": ["Add pauses so the sadness lands."]}
    assert prompts.check_tips(raw) == raw                                      # no facts: no feeling check
    with pytest.raises(prompts.FeelingWords) as e:
        prompts.check_tips(raw, DELIVERY)
    assert e.value.words == ["sadness"] and isinstance(e.value, ValueError)
    assert prompts.check_tips(raw, {**DELIVERY, "flat": True}) == raw
    assert "sadness" in prompts.feelings_retry_note(e.value.words)


def test_tips_messages_feeling_note():
    assert prompts.NO_FEELINGS_NOTE in prompts.tips_messages("en-IN", DELIVERY)[1]
    assert prompts.NO_FEELINGS_NOTE not in prompts.tips_messages("en-IN", {**DELIVERY, "flat": True})[1]


def test_clean_tips():
    t, p = prompts.TEMPLATE_TIPS["en-IN"], prompts.TEMPLATE_PRAISE["en-IN"]
    out = prompts.clean_tips({"praise": "Your regret showed.", "tips": ["Lower it so the defeat lands.", "Pause before final."]},
                             DELIVERY, "en-IN")
    assert out == {"praise": p["pace"], "tips": ["Pause before final."]}
    out = prompts.clean_tips({"praise": "Good pace.", "tips": ["Show the grief.", "More sorrow."]}, DELIVERY, "en-IN")
    assert out == {"praise": "Good pace.", "tips": [t["pitch/too_high"], t["rushed"].replace("{word}", "hate")]}
    flat = {**DELIVERY, "flat": True}
    assert prompts.clean_tips({"praise": "Good.", "tips": ["Show the grief."]}, flat, "en-IN")["tips"] == ["Show the grief."]
    with pytest.raises(ValueError):
        prompts.clean_tips({"praise": "", "tips": []}, DELIVERY, "en-IN")


# ---------------------------------------------------------------- template_tips

def test_templates_complete_and_clean():
    keys = {f"{b}/{s}" for b in BARS for s in ("too_low", "too_high")}
    keys |= {"emotion/too_low", "pauses/missed_word", "rushed", "flat", "generic"}
    for lang in LANGS:
        assert set(prompts.TEMPLATE_TIPS[lang]) == keys
        assert set(prompts.TEMPLATE_PRAISE[lang]) == set(BARS) | {"emotion", "generic"}
        for key, text in prompts.TEMPLATE_TIPS[lang].items():
            assert text.strip() and not has_number(text)
            assert ("{word}" in text) == (key in ("pauses/missed_word", "rushed"))
        for text in prompts.TEMPLATE_PRAISE[lang].values():
            assert text.strip() and not has_number(text) and len(text.split()) <= 15


@pytest.mark.parametrize("lang", LANGS)
def test_template_tips_every_bar_and_side(lang):
    combos = [(b, s) for b in BARS for s in ("too_low", "too_high")] + [("emotion", "too_low"), ("emotion", "ok")]
    for bar, side in combos:
        for flat in (False, True):
            facts = {"flat": flat, "best_bar": {"bar": "pitch" if bar != "pitch" else "pace", "side": "ok"},
                     "misses": [{"bar": bar, "side": side}], "missed_word": None, "rushed_words": []}
            out = prompts.template_tips(facts, lang)
            assert out["praise"].strip() and 1 <= len(out["tips"]) <= 2
            assert all(t.strip() and "{" not in t and not has_number(t) for t in out["tips"])
            assert prompts.check_tips(out) == out
            if flat:
                assert out["tips"][0] == prompts.TEMPLATE_TIPS[lang]["flat"]
            else:
                assert out["tips"][0] != prompts.TEMPLATE_TIPS[lang]["flat"]
                assert out["tips"][0] != prompts.TEMPLATE_TIPS[lang]["generic"]


@pytest.mark.parametrize("lang", LANGS)
def test_template_tips_words_and_order(lang):
    t, p = prompts.TEMPLATE_TIPS[lang], prompts.TEMPLATE_PRAISE[lang]
    word = {"en-IN": "remember", "ta-IN": "ஞாபகம்", "hi-IN": "चेहरा"}[lang]
    facts = {"flat": False, "best_bar": {"bar": "loudness", "side": "ok"},
             "misses": [{"bar": "pauses", "side": "too_low"}, {"bar": "pace", "side": "too_high"}],
             "missed_word": word, "rushed_words": ["hurry"]}
    out = prompts.template_tips(facts, lang)
    assert out["praise"] == p["loudness"]
    assert out["tips"] == [t["pauses/missed_word"].replace("{word}", word), t["pace/too_high"]]
    assert word in out["tips"][0]

    facts.update(misses=[{"bar": "pitch", "side": "too_high"}])          # room left: rushed word goes next
    assert prompts.template_tips(facts, lang)["tips"] == [t["pitch/too_high"], t["rushed"].replace("{word}", "hurry")]

    facts.update(misses=[], missed_word=None, rushed_words=[])           # nothing missed: invite another reading
    assert prompts.template_tips(facts, lang)["tips"] == [t["generic"]]
    facts.update(rushed_words=["hurry"])
    assert prompts.template_tips(facts, lang)["tips"] == [t["rushed"].replace("{word}", "hurry"), t["generic"]]

    facts.update(flat=True, misses=[{"bar": "emotion", "side": "too_low"}, {"bar": "strength", "side": "too_low"}])
    assert prompts.template_tips(facts, lang)["tips"] == [t["flat"], t["strength/too_low"]]   # no double "feeling" tip

    assert prompts.template_tips({"best_bar": None, "misses": []}, lang) == {"praise": p["generic"],
                                                                             "tips": [t["generic"]]}


def test_template_tips_unknown_language_and_digit_words():
    facts = {"flat": False, "best_bar": {"bar": "pace", "side": "ok"},
             "misses": [{"bar": "pauses", "side": "too_low"}], "missed_word": "20", "rushed_words": ["100"]}
    out = prompts.template_tips(facts, "fr-FR")
    assert out["praise"] == prompts.TEMPLATE_PRAISE["en-IN"]["pace"]
    assert out["tips"] == [prompts.TEMPLATE_TIPS["en-IN"]["pauses/too_low"]]
