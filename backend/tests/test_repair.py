"""prompts.repair_scene: fix small LLM slips seen live, leave real failures to check_scene."""
import copy, sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import prompts

DIALOGUE = "You thought you could stop me but look who is shaking now my old friend"   # 15 words


def _style(name="bitter rage", p=4, **emo):
    return {"name": name, "pitch": "lower", "pace": "slower", "pauses": "some", "loudness": "louder",
            "strength": "high", "pause_before_word": p,
            "emotions": {"angry": 0, "happy": 0, "sad": 0, "fear": 0, **(emo or {"angry": 1})}}


def _scene(*styles):
    return {"title": "Last words", "setup": "A villain falls.", "character": "Villain",
            "partner_line": "It's over.", "dialogue": DIALOGUE, "styles": list(styles)}


@pytest.mark.parametrize("p", [0, 15, 40, -7])
def test_bad_pause_becomes_minus_one(p):
    out = prompts.check_scene(prompts.repair_scene(_scene(_style(p=p), _style("quiet sorrow", sad=1))))
    assert out["styles"][0]["pause_before_word"] == -1


def test_good_pause_kept():
    out = prompts.check_scene(prompts.repair_scene(_scene(_style(p=5), _style("quiet sorrow", sad=1))))
    assert out["styles"][0]["pause_before_word"] == 5


def test_zero_weight_style_dropped_when_two_remain():
    zero = _style("empty", angry=0, sad=0)
    zero["emotions"] = {"angry": 0, "happy": 0, "sad": 0, "fear": 0}
    out = prompts.check_scene(prompts.repair_scene(_scene(_style(), zero, _style("quiet sorrow", sad=1))))
    assert [s["name"] for s in out["styles"]] == ["bitter rage", "quiet sorrow"]


def test_zero_weight_style_kept_when_it_would_leave_one():
    zero = _style("empty")
    zero["emotions"] = {"angry": 0, "happy": 0, "sad": 0, "fear": 0}
    with pytest.raises(ValueError):                       # still rejected: only one real style
        prompts.check_scene(prompts.repair_scene(_scene(_style(), zero)))


def test_four_styles_trimmed_to_three():
    out = prompts.check_scene(prompts.repair_scene(_scene(*[_style(f"style {c}") for c in "abcd"])))
    assert len(out["styles"]) == 3


@pytest.mark.parametrize("bad", ["S1", "s2", "x", ""])
def test_junk_name_replaced_from_strongest_emotion(bad):
    out = prompts.check_scene(prompts.repair_scene(_scene(_style(bad, sad=.8, fear=.2), _style())))
    assert out["styles"][0]["name"] == "quiet sorrow"


def test_duplicate_repaired_names_told_apart():
    a, b = _style("S1", sad=1), _style("S2", sad=1)
    b["loudness"] = "softer"
    names = [s["name"] for s in prompts.check_scene(prompts.repair_scene(_scene(a, b)))["styles"]]
    assert len(set(names)) == 2


def test_wrong_script_still_rejected():
    with pytest.raises(ValueError, match="Tamil"):
        prompts.check_scene(prompts.repair_scene(_scene(_style(), _style("quiet sorrow", sad=1))), "ta-IN")


@pytest.mark.parametrize("bad", ["TCA-006", "Title", "x", ""])
def test_junk_title_replaced_by_character(bad):
    raw = {**_scene(_style(), _style("quiet sorrow", sad=1)), "title": bad}
    assert prompts.check_scene(prompts.repair_scene(raw))["title"] == "Villain"


def test_good_title_kept():
    assert prompts.check_scene(prompts.repair_scene(_scene(_style(), _style("quiet sorrow", sad=1))))["title"] == "Last words"


def test_does_not_mutate_input_and_tolerates_junk():
    raw = _scene(_style(p=0), _style("quiet sorrow", sad=1))
    before = copy.deepcopy(raw)
    prompts.repair_scene(raw)
    assert raw == before
    assert prompts.repair_scene("not a scene") == "not a scene"
    assert prompts.repair_scene({"styles": None}) == {"styles": None}
