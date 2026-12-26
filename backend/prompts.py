"""LLM prompts, scene validation, fallback scenes and template tips (BUILD.md section 6).

The signatures below are the contract that rounds.py / main.py code against.
Do not change a signature without updating rounds.py.
An LLM never produces or changes a score: it only writes scenes and words tips from measured facts.
"""
import copy, json, random, re, string, unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, Field, StringConstraints, ValidationError, field_validator, \
    model_validator

import engine

LANGUAGE_NAMES: dict[str, str] = {"en-IN": "English", "ta-IN": "Tamil", "hi-IN": "Hindi"}

# One fixed, neutral line per language, 8-12 words, read for the mic check. The frontend shows the same text.
MIC_CHECK_LINES: dict[str, str] = {
    "en-IN": "This morning I went to the market and bought fresh vegetables.",
    "ta-IN": "இன்று காலை நான் கடைக்குச் சென்று காய்கறிகளும் பழங்களும் வாங்கி வந்தேன்.",
    "hi-IN": "आज सुबह मैं बाज़ार गया और ताज़ी सब्ज़ियाँ और फल खरीदकर लाया।",
}

# English mood seeds for the scene LLM, so scenes vary. Safe by the prompt's rules: villains and death are fine.
MOODS: list[str] = [
    "dying villain",
    "betrayed friend",
    "proud parent",
    "lottery winner",
    "lost traveller",
    "nervous job interview",
    "farewell at a railway station",
    "cricket captain before the final",
    "a ghost who wants to be remembered",
    "jealous sibling at a wedding",
    "king who has lost his kingdom",
    "detective confronting the culprit",
    "student who failed an exam",
    "old friends meeting after many years",
    "stranded astronaut calling mission control",
    "street vendor whose cart was taken away",
    "grandmother telling a ghost story",
    "singer who just lost a competition",
    "fisherman caught in a storm",
    "thief who wants to confess",
    "teacher on the last day before retirement",
    "pilot announcing an emergency landing",
]

FALLBACK_PATH = Path(__file__).with_name("fallback_scenes.json")
# The mood each bundled scene was written for, in the same order as fallback_scenes.json.
# fallback_scene(lang, "dying villain") returns the villain scene, so a demo survives an LLM outage.
FALLBACK_MOODS: dict[str, list[str]] = {
    "en-IN": ["dying villain", "betrayed friend", "lottery winner"],
    "ta-IN": ["dying villain", "betrayed friend", "proud parent"],
    "hi-IN": ["dying villain", "farewell at a railway station", "cricket captain before the final"],
}

# Live test: with only the system prompt, Tamil requests came back in English. Naming the script in the
# user message fixed it, and check_scene(raw, language) enforces it.
SCRIPTS: dict[str, str] = {"en-IN": "English", "ta-IN": "Tamil script (தமிழ்)", "hi-IN": "Devanagari script (हिन्दी)"}
SCRIPT_BLOCKS: dict[str, tuple[int, int]] = {"ta-IN": (0x0B80, 0x0BFF), "hi-IN": (0x0900, 0x097F)}
MIN_SCRIPT_SHARE = .6       # share of letters in title + setup + partner_line + dialogue that must be in the script
MIN_DIALOGUE_WORDS = 6      # hard floor; the prompt asks for 12-30, live outputs gave 8-11

SCENE_SYSTEM = """You write short acting exercises for a voice coach app.
Write everything the user sees in {language_name}, in its own script. Style names are in English.

- setup: at most 30 words. Say who the character is, what just happened and how they feel.
- partner_line: at most 15 words. The other character says it just before the user speaks.
- dialogue: 12 to 30 words, original, natural to say aloud, with no digits, stage directions or emojis.
- The words must make sense with more than one emotion.
- styles: 2 or 3 clearly different and equally valid ways to perform the dialogue.
  - emotions: weights for angry, happy, sad and fear that add up to 1. Use at most two above 0.
  - pause_before_word: the 0-based position, counting words split by spaces, of the one word that most
    deserves a pause before it. Never 0. Use -1 if no pause matters.
  - A style must not need whispering.
- Never use lines from real films, songs or books, or real people's names.
- No sexual content, no self-harm, no slurs. Villains and death scenes are fine."""

TIPS_SYSTEM = """You are a warm, direct acting coach. Write in {language_name}.
You get measured facts about one take as JSON. Use only those facts.
- praise: one sentence, at most 15 words, about the strongest bar.
- tips: one or two, at most 20 words each, about the biggest misses. Say what to do next time, and name
  the exact word when one is given.
- Never mention numbers, points or scores.
- Never say which emotion you heard. Say what didn't come through yet, for example "the sadness isn't
  clear yet".
- If flat is true, the first tip is about committing to the feeling."""

MISS_SHARE = .05            # a bar is a "miss" only when it lost more than this share of its points


def _language_name(language: str) -> str:
    try:
        return LANGUAGE_NAMES[language]
    except (KeyError, TypeError):
        raise ValueError(f"unsupported language: {language!r}") from None


def _has_number(text: str) -> bool:
    """Any Unicode number character: ASCII, Devanagari and Tamil digits, Tamil number signs, numerals."""
    return any(unicodedata.category(c)[0] == "N" for c in text)


def _letters(text: str) -> list[str]:
    return [c for c in text if unicodedata.category(c).startswith("L")]


# ---------------------------------------------------------------- scene

def scene_messages(language: str, mood: str | None) -> tuple[str, str]:
    """(system, user) for ask(..., name="scene", schema=SCENE, think=True). Random mood from MOODS if None."""
    name = _language_name(language)
    mood = " ".join(str(mood or "").split())[:120] or random.choice(MOODS)   # one line, short: it is user input
    user = (f"Mood: {mood}\nLanguage: {name}. Write title, setup, character, partner_line and dialogue only in "
            f"{name}, in {SCRIPTS[language]}. Do not write them in English.")
    return SCENE_SYSTEM.format(language_name=name), user


def _no_bool(v):
    if isinstance(v, bool):
        raise ValueError("must be a number, not true/false")
    return v


def _label(v):
    return v.strip().lower() if isinstance(v, str) else v


_Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
_Weight = Annotated[float, BeforeValidator(_no_bool), Field(ge=0, allow_inf_nan=False)]
_Index = Annotated[int, BeforeValidator(_no_bool)]


def _choice(*values):
    return Annotated[Literal[values], BeforeValidator(_label)]


class _Emotions(BaseModel):
    angry: _Weight
    happy: _Weight
    sad: _Weight
    fear: _Weight

    @model_validator(mode="after")
    def _some_weight(self):
        if self.angry + self.happy + self.sad + self.fear <= 0:
            raise ValueError("emotion weights must not all be 0")
        return self


class _Style(BaseModel):
    name: _Text
    pitch: _choice("lower", "normal", "higher")
    pace: _choice("slower", "normal", "faster")
    pauses: _choice("few", "some", "many")
    loudness: _choice("softer", "normal", "louder")
    strength: _choice("low", "medium", "high")
    pause_before_word: _Index
    emotions: _Emotions

    @field_validator("name")
    @classmethod
    def _real_name(cls, v: str) -> str:
        if len(_letters(v)) < 3 or re.fullmatch(r"s\d+", v, re.IGNORECASE):   # live outputs had "S1"
            raise ValueError("style name must be a real name such as 'bitter rage'")
        return v


class _Scene(BaseModel):
    title: _Text
    setup: _Text
    character: _Text
    partner_line: _Text
    dialogue: _Text
    styles: Annotated[list[_Style], Field(min_length=2, max_length=3)]

    @field_validator("dialogue")
    @classmethod
    def _speakable(cls, v: str) -> str:
        if _has_number(v):
            raise ValueError("dialogue must not contain digits (pace counts letters)")
        if len(v.split()) < MIN_DIALOGUE_WORDS:
            raise ValueError(f"dialogue must have at least {MIN_DIALOGUE_WORDS} words")
        return v

    @model_validator(mode="after")
    def _pauses_inside(self):
        n = len(self.dialogue.split())
        for s in self.styles:
            p = s.pause_before_word
            if p != -1 and not 1 <= p < n:
                raise ValueError(f"pause_before_word {p} must be -1 or between 1 and {n - 1}")
        return self


def _errors(e: ValidationError) -> str:
    return "; ".join(f"{'.'.join(map(str, x['loc'])) or 'scene'}: {x['msg']}" for x in e.errors()[:5])


def _check_script(scene: dict, language: str) -> None:
    if language not in SCRIPT_BLOCKS:
        return
    lo, hi = SCRIPT_BLOCKS[language]
    letters = _letters(" ".join(scene[k] for k in ("title", "setup", "partner_line", "dialogue")))
    share = sum(lo <= ord(c) <= hi for c in letters) / max(len(letters), 1)
    if share < MIN_SCRIPT_SHARE:
        raise ValueError(f"scene is not written in {SCRIPTS[language]}")


def check_scene(raw: dict, language: str | None = None) -> dict:
    """Pydantic check of an LLM scene. Returns a normalised copy (emotion weights divided by their sum,
    pause_before_word -1 kept as -1). Raises ValueError if invalid. With a language, ta-IN and hi-IN text
    must be mostly in Tamil / Devanagari script."""
    if language is not None:
        _language_name(language)
    try:
        scene = _Scene.model_validate(raw).model_dump()
    except ValidationError as e:
        raise ValueError(f"invalid scene: {_errors(e)}") from None
    for s in scene["styles"]:
        total = sum(s["emotions"].values())
        s["emotions"] = {k: v / total for k, v in s["emotions"].items()}
    if language is not None:
        _check_script(scene, language)
    return scene


# Live test (27 Dec): only 3 of 9 LLM scenes passed check_scene. 4 of the 6 rejections were small, fixable slips,
# so repair those before checking and keep the strict check for everything else (wrong script, bad labels...).
_EMOTION_NAMES = {"angry": "fiery anger", "happy": "bright joy", "sad": "quiet sorrow", "fear": "shaky fear"}


def _weight_sum(style: dict) -> float:
    e = style.get("emotions")
    if not isinstance(e, dict):
        return 0.0
    vals = [v for v in e.values() if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0]
    return float(sum(vals))


def repair_scene(raw: dict) -> dict:
    """Fix the LLM slips that don't change what the scene means, so we don't throw away a good scene:
    pause_before_word 0 or past the end -> -1 (no pause check); a style with no emotion weight is dropped while
    at least two remain; more than three styles -> the first three; a junk style name ("S1") -> a name from its
    strongest emotion. Returns a copy; anything else is left for check_scene to accept or reject."""
    if not isinstance(raw, dict) or not isinstance(raw.get("styles"), list):
        return raw
    scene = copy.deepcopy(raw)
    n = len(str(scene.get("dialogue", "")).split())
    styles = [s for s in scene["styles"] if isinstance(s, dict)]
    good = [s for s in styles if _weight_sum(s) > 0]
    styles = (good if len(good) >= 2 else styles)[:3]
    for s in styles:
        p = s.get("pause_before_word")
        if isinstance(p, int) and not isinstance(p, bool) and p != -1 and not 1 <= p < n:
            s["pause_before_word"] = -1
        name = s.get("name")
        if not isinstance(name, str) or len(_letters(name)) < 3 or re.fullmatch(r"\s*s\d+\s*", name, re.IGNORECASE):
            e = s.get("emotions") if isinstance(s.get("emotions"), dict) else {}
            top = max(_EMOTION_NAMES, key=lambda k: e.get(k, 0) if isinstance(e.get(k, 0), (int, float)) else 0)
            s["name"] = _EMOTION_NAMES[top]
    names = [s.get("name") for s in styles]
    for s in styles:                         # two styles both repaired to "quiet sorrow": tell them apart
        if names.count(s.get("name")) > 1 and isinstance(s.get("loudness"), str):
            s["name"] = f"{s['name']}, {s['loudness']}"
    scene["styles"] = styles
    title, character = scene.get("title"), scene.get("character")
    if isinstance(character, str) and character.strip() and (     # live: a Tamil scene titled "TCA-006"
            not isinstance(title, str) or len(_letters(title)) < 3 or _has_number(title)
            or re.fullmatch(r"\s*title\s*", title, re.IGNORECASE)):
        scene["title"] = character.strip()
    return scene


@lru_cache(maxsize=1)
def _fallbacks() -> dict:
    return json.loads(FALLBACK_PATH.read_text(encoding="utf-8"))


def _fallback_index(language: str, mood: str | None, n: int) -> int:
    """The scene written for a matching mood ("villain" finds "dying villain"), otherwise a random one."""
    words = {w for w in re.findall(r"[a-z]+", str(mood or "").lower()) if len(w) >= 4}
    hits = [len(words & set(tag.split())) for tag in FALLBACK_MOODS.get(language, [])[:n]]
    best = max(hits, default=0)
    return hits.index(best) if best else random.randrange(n)


def fallback_scene(language: str, mood: str | None = None) -> dict:
    """A random, already valid scene for `language` from fallback_scenes.json (same shape as SCENE).
    A mood that matches one of FALLBACK_MOODS picks that scene."""
    _language_name(language)
    scenes = _fallbacks().get(language)
    if not scenes:
        raise ValueError(f"no fallback scenes for {language}")
    return check_scene(copy.deepcopy(scenes[_fallback_index(language, mood, len(scenes))]), language)


# ---------------------------------------------------------------- tips

_QUOTES = string.punctuation + "“”‘’«»…।॥ \t\n"


def _word(text) -> str | None:
    """A transcript word fit to quote in a tip: punctuation trimmed, and none with digits (tips never show numbers)."""
    w = str(text or "").strip(_QUOTES)
    return w if w and not _has_number(w) else None


def tip_facts(scene: dict, result: dict, words: list[dict]) -> dict:
    """The only facts sent to the tips LLM: setup, dialogue, style, flat, best bar, two biggest misses
    (each with side), missed_word, rushed_words(words). `result` is engine.score(...) output.
    No total and no numbers: the tips prompt forbids mentioning them."""
    bars = result.get("bars") or {}
    share = {k: b["got"] / b["of"] for k, b in bars.items() if b.get("of")}
    best = max(share, key=share.get) if share else None      # ties: the first bar in engine order
    lost = sorted((k for k in share if k != best and 1 - share[k] > MISS_SHARE), key=lambda k: share[k])
    rushed = [w for w in map(_word, engine.rushed_words(words)) if w]
    return {
        "setup": scene["setup"],
        "dialogue": scene["dialogue"],
        "style": result["style"],
        "flat": bool(result.get("flat")),
        "best_bar": {"bar": best, "side": bars[best]["side"]} if best else None,
        "misses": [{"bar": k, "side": bars[k]["side"]} for k in lost[:2]],
        "missed_word": _word((bars.get("pauses") or {}).get("missed_word")),
        "rushed_words": rushed,
    }


# Live test (27 Dec): given raw {"bar": "pauses", "side": "too_low"} + "missed_word": "with", the LLM wrote
# "Slow down on the word with", and Tamil tips copied English bar names ("(pauses)"). So the LLM gets the same
# facts with every bar and side spelled out in plain words. tip_facts keeps its keys for template_tips.
_MEANS = {
    "pace/too_high": "spoke too fast", "pace/too_low": "spoke too slowly", "pace/ok": "pace was right",
    "pauses/too_high": "paused too much or too long", "pauses/too_low": "too few pauses",
    "pauses/ok": "pauses were right overall",
    "pitch/too_high": "voice pitched too high", "pitch/too_low": "voice pitched too low", "pitch/ok": "pitch was right",
    "loudness/too_high": "too loud", "loudness/too_low": "too soft", "loudness/ok": "loudness was right",
    "strength/too_high": "pushed too hard, over the top", "strength/too_low": "not enough force or intensity",
    "strength/ok": "intensity was right",
    "emotion/too_low": "the intended feeling didn't come through yet",
    "emotion/ok": "the intended feeling came through only partly",
}


def _plain(item: dict | None) -> str | None:
    return _MEANS.get(f"{item['bar']}/{item['side']}") if item else None


def tips_messages(language: str, facts: dict) -> tuple[str, str]:
    """(system, user) for ask(..., name="tips", schema=TIPS, think=False)."""
    name = _language_name(language)
    view = {
        "setup": facts.get("setup"), "dialogue": facts.get("dialogue"),
        "played_as": facts.get("style"), "flat": facts.get("flat"),
        "strongest": _plain(facts.get("best_bar")),
        "biggest_misses": [m for m in map(_plain, facts.get("misses") or []) if m],
        "should_pause_just_before_word": facts.get("missed_word"),
        "words_said_too_fast": facts.get("rushed_words") or [],
    }
    # Live browser test: with no emotion bar the LLM still wrote "Commit to the bitterness", and turned
    # words_said_too_fast into "watch your volume". Tie every tip to one listed fact.
    note = (f"\nWrite praise and tips only in {name}"
            + (f", in {SCRIPTS[language]}" if language != "en-IN" else "")
            + ". Don't copy the English field names or labels into them."
            + " Each tip must fix exactly one listed fact: an item of biggest_misses, should_pause_just_before_word"
            + " (pause before that word) or words_said_too_fast (slow down on those words)."
            + ("" if feelings_allowed(facts) else NO_FEELINGS_NOTE))
    return TIPS_SYSTEM.format(language_name=name), json.dumps(view, ensure_ascii=False) + note


def check_tips(raw: dict, facts: dict | None = None) -> dict:
    """Validate LLM tips: non-empty praise, 1-2 non-empty tips (extra dropped). Raises ValueError if invalid.
    With `facts`, also raises FeelingWords when a note names a feeling that wasn't measured (see feelings_allowed)."""
    if not isinstance(raw, dict):
        raise ValueError("tips must be an object")
    praise, tips = raw.get("praise"), raw.get("tips")
    if not isinstance(praise, str) or not praise.strip():
        raise ValueError("praise must be a non-empty string")
    if not isinstance(tips, list) or not all(isinstance(t, str) for t in tips):
        raise ValueError("tips must be a list of strings")
    tips = [t.strip() for t in tips if t.strip()][:2]
    if not tips:
        raise ValueError("at least one tip is needed")
    if any(_has_number(t) for t in [praise, *tips]):
        raise ValueError("tips must not mention numbers")
    out = {"praise": praise.strip(), "tips": tips}
    if facts is not None and not feelings_allowed(facts):
        found = feeling_words([out["praise"], *tips], facts)
        if found:
            raise FeelingWords(found)
    return out


# ---------------------------------------------------------------- feeling words (E17)
# Delivery mode measures pitch, pace, pauses, loudness and strength, never a feeling. Live (27 Dec, 6 of 6 English
# takes) the tips LLM still explained its tips with one: "Add more pauses so the sadness isn't clear yet",
# "Lower your pitch so the regret sounds grounded". The fact each tip fixed was right; the feeling was invented.
# So: a firmer note, then a word check; one retry told which words to drop; then anything still naming a feeling
# is swapped for template wording. Lists are word starts, matched at the start of a word, nukta-free for Hindi.

NO_FEELINGS_NOTE = (" Nothing was measured about feelings: don't name any feeling, emotion or mood, don't say one did"
                    " or didn't come through, and don't explain a tip with one. Say only what to do with the voice.")

_FEELINGS_EN = re.compile(r"\b(?:" + "|".join([
    r"sad(?:ness|ly|der|dest)?", r"sorrow\w*", r"grie(?:f|v\w*)", r"ang(?:er\w*|ry|rier|rily)", r"rag(?:e|es|ing)",
    r"enrag\w*", r"fury", r"furious\w*", r"happ(?:y|ier|iest|iness|ily)", r"unhapp\w*", r"joy\w*", r"glee\w*",
    r"delight\w*", r"elat\w*", r"ecsta\w*", r"euphori\w*", r"cheer\w*", r"fear\w*", r"afraid", r"scar(?:ed|y)",
    r"terr(?:or|ified|ify\w*)", r"dread\w*", r"panic\w*", r"anxi\w*", r"nervous\w*", r"worr(?:y|ied|ies|ying)",
    r"relie(?:f|ved?)", r"regret\w*", r"bitter\w*", r"despair\w*", r"desperat\w*", r"hope(?:s|d|ful\w*|less\w*)?",
    r"lov(?:e|es|ed|ing)", r"hat(?:e|es|ed|red)", r"excit\w*", r"pride", r"proud\w*", r"sham(?:e|ed|eful)",
    r"asham\w*", r"guilt\w*", r"longing", r"yearn\w*", r"emotion\w*", r"feelings?", r"moods?", r"melanchol\w*",
    r"gloom\w*", r"miser(?:y|able)", r"frustrat\w*", r"irritat\w*", r"annoy\w*", r"upset", r"hurt\w*",
    r"pain(?:ful|ed)?", r"contempt\w*", r"disgust\w*", r"resent\w*", r"jealous\w*", r"envy", r"envious",
    r"nostalg\w*", r"wistful\w*", r"lonel\w*", r"heart(?:break\w*|broken|ache)", r"tender(?:ness|ly)?",
    r"vulnerab\w*", r"menac\w*", r"defeat\w*", r"resign(?:ed|ation)", r"triumph\w*", r"smug\w*", r"arrogan\w*",
    r"defian\w*", r"shock(?:ed)?", r"heavy-hearted",
]) + r")\b", re.I)

_FEELINGS_INDIC = (
    # Tamil
    "உணர்வ", "உணர்ச்சி", "சோக", "கோப", "ஆத்திர", "மகிழ்ச்சி", "சந்தோஷ", "ஆனந்த", "பயம்", "பயத்", "பயந்", "பீதி",
    "நிம்மதி", "வருத்த", "துக்க", "துயர", "ஏமாற்ற", "கவலை", "வெறுப்ப", "வேதனை", "விரக்தி", "தோல்வி", "பெருமித",
    "அவமான", "குற்றவுணர்", "ஏக்க", "பதற்ற", "கலக்க",
    # Hindi (nukta removed: ख़ुशी -> खुशी)
    "भाव", "जज्ब", "एहसास", "अहसास", "दुख", "दुःख", "उदास", "गुस्स", "क्रोध", "खुश", "डर", "भय", "राहत", "पछता",
    "अफसोस", "निराश", "नफरत", "घबरा", "बेचैन", "गर्व", "शर्म", "मायूस", "हताश", "आनंद", "उत्साह", "दर्द", "चिंता",
    "पीडा", "गम", "इमोशन", "फीलिंग",
)

_QUOTED = re.compile(r"[\"“‘«][^\"”’»]*[\"”’»]|(?<!\w)'[^']*'(?!\w)")
_SPLIT = re.compile(r"[\s.,;:!?।॥\"'“”‘’«»()\[\]\-—–…]+")


def _nukta_free(text: str) -> str:
    """Hindi nukta dropped (ग़ुस्सा -> गुस्सा), then recomposed: NFD alone would split Tamil vowel signs (ோ -> ெ + ா)."""
    return unicodedata.normalize("NFC", unicodedata.normalize("NFD", text).replace("\u093c", ""))


_FEELINGS_INDIC = tuple(_nukta_free(w) for w in _FEELINGS_INDIC)


def feelings_allowed(facts: dict) -> bool:
    """Feeling talk is earned only when a feeling was measured: a flat read, or the emotion bar is the best or a miss."""
    return bool(facts.get("flat")) or any((m or {}).get("bar") == "emotion"
                                          for m in [facts.get("best_bar"), *(facts.get("misses") or [])])


def feeling_words(texts: list[str], facts: dict | None = None) -> list[str]:
    """Feeling words named in `texts`, in order, without repeats. Quoted text and the transcript words the tips are
    about (missed_word, rushed_words) are skipped, so "Don't rush 'hate'" is fine."""
    facts = facts or {}
    skip = {_nukta_free(w).lower() for w in [facts.get("missed_word"), *(facts.get("rushed_words") or [])] if w}
    found: list[str] = []
    for text in texts:
        text = _nukta_free(_QUOTED.sub(" ", text or ""))
        for token in _SPLIT.split(text):
            low = token.lower()
            if not low or low in skip:
                continue
            m = _FEELINGS_EN.fullmatch(low) or next((s for s in _FEELINGS_INDIC if low.startswith(s)), None)
            if m and token not in found:
                found.append(token)
    return found


class FeelingWords(ValueError):
    """Tips named a feeling that wasn't measured. `words` lists them, for the retry note."""
    def __init__(self, words: list[str]):
        super().__init__("tips name a feeling that wasn't measured")
        self.words = words


def feelings_retry_note(words: list[str]) -> str:
    """Appended to the tips user message for the one retry."""
    return (f"\nYour last answer named a feeling ({', '.join(words)}). Nothing was measured about feelings."
            " Write the praise and tips again with no feeling, emotion or mood in them.")


def clean_tips(raw: dict, facts: dict, language: str) -> dict:
    """Last resort after the retry: keep what doesn't name a feeling, swap the rest for template wording.
    Raises ValueError for malformed tips (the caller then uses template_tips)."""
    out = check_tips(raw)
    if feelings_allowed(facts):
        return out
    fallback = template_tips(facts, language)
    praise = fallback["praise"] if feeling_words([out["praise"]], facts) else out["praise"]
    tips = [t for t in out["tips"] if not feeling_words([t], facts)]
    return {"praise": praise, "tips": tips or fallback["tips"]}


# Fallback tips, one set per language. "<bar>/<side>": the value was measured below (too_low) or above
# (too_high) the winning style's target range. Never name an emotion that was heard; never use numbers.
TEMPLATE_TIPS: dict[str, dict[str, str]] = {
    "en-IN": {
        "pitch/too_low": "Lift your voice a little higher than your everyday tone.",
        "pitch/too_high": "Bring your pitch down and let your voice sit lower and steadier.",
        "pace/too_low": "Pick up the pace a little so the lines keep moving.",
        "pace/too_high": "Slow down and let each phrase land.",
        "pauses/too_low": "Leave a few clear pauses so the words can sink in.",
        "pauses/too_high": "Use fewer, shorter pauses and keep the thought flowing.",
        "loudness/too_low": "Speak out more and let your voice fill the room.",
        "loudness/too_high": "Bring the volume down; you don't need to push this hard.",
        "strength/too_low": "Put more force behind the words and mean every one of them.",
        "strength/too_high": "Ease off the force a little so it sounds less pushed.",
        "emotion/too_low": "The feeling isn't clear yet. Picture the moment before you speak and let it colour every line.",
        "pauses/missed_word": "Take a breath just before “{word}”.",
        "rushed": "Don't rush “{word}”; give it its full weight.",
        "flat": "Commit to the feeling. Right now it sounds close to your everyday voice.",
        "generic": "That worked well. Next time, try the same lines in a completely different way.",
    },
    "ta-IN": {
        "pitch/too_low": "உங்கள் வழக்கமான குரலை விடக் கொஞ்சம் உயர்ந்த சுருதியில் பேசுங்கள்.",
        "pitch/too_high": "சுருதியைக் கொஞ்சம் இறக்குங்கள்; குரல் தாழ்வாகவும் நிதானமாகவும் இருக்கட்டும்.",
        "pace/too_low": "வேகத்தைக் கொஞ்சம் கூட்டுங்கள்; வரிகள் தொய்வில்லாமல் ஓடட்டும்.",
        "pace/too_high": "கொஞ்சம் நிதானமாகப் பேசுங்கள்; ஒவ்வொரு வரியும் மனதில் பதியட்டும்.",
        "pauses/too_low": "இடையிடையே சில தெளிவான இடைவெளிகள் விடுங்கள்; வார்த்தைகள் மனதில் இறங்கட்டும்.",
        "pauses/too_high": "இடைவெளிகளைக் குறையுங்கள்; பேச்சு தொடர்ந்து ஓடட்டும்.",
        "loudness/too_low": "இன்னும் சத்தமாகப் பேசுங்கள்; உங்கள் குரல் அறை முழுக்க நிறையட்டும்.",
        "loudness/too_high": "சத்தத்தைக் கொஞ்சம் குறையுங்கள்; இவ்வளவு கத்த வேண்டியதில்லை.",
        "strength/too_low": "வார்த்தைகளுக்கு இன்னும் அழுத்தம் கொடுங்கள்; ஒவ்வொன்றையும் மனதாரச் சொல்லுங்கள்.",
        "strength/too_high": "அழுத்தத்தைக் கொஞ்சம் தளர்த்துங்கள்; குரல் இயல்பாக வரட்டும்.",
        "emotion/too_low": "உணர்வு இன்னும் தெளிவாக வரவில்லை; பேசும் முன் அந்தத் தருணத்தை மனதில் கொண்டு வாருங்கள்.",
        "pauses/missed_word": "“{word}” சொல்வதற்கு முன் ஒரு கணம் நிறுத்தி மூச்சு விடுங்கள்.",
        "rushed": "“{word}” என்ற வார்த்தையை அவசரப்படாமல் முழுமையாகச் சொல்லுங்கள்.",
        "flat": "உணர்வுக்குள் முழுமையாக இறங்குங்கள்; குரல் இன்னும் உங்கள் சாதாரணப் பேச்சு போலவே இருக்கிறது.",
        "generic": "நன்றாக இருந்தது! அடுத்த முறை இதே வரிகளை முற்றிலும் வேறு விதத்தில் நடித்துப் பாருங்கள்.",
    },
    "hi-IN": {
        "pitch/too_low": "अपनी आम आवाज़ से थोड़ा ऊँचे सुर में बोलिए।",
        "pitch/too_high": "सुर थोड़ा नीचे लाइए; आवाज़ को गहरा और स्थिर रहने दीजिए।",
        "pace/too_low": "रफ़्तार थोड़ी बढ़ाइए, ताकि लाइनें रुकी-रुकी न लगें।",
        "pace/too_high": "थोड़ा धीमे बोलिए और हर बात को असर करने दीजिए।",
        "pauses/too_low": "बीच-बीच में कुछ साफ़ ठहराव लीजिए, ताकि शब्द दिल तक पहुँचें।",
        "pauses/too_high": "ठहराव कम कीजिए और बात को लगातार बहने दीजिए।",
        "loudness/too_low": "थोड़ा खुलकर बोलिए; आपकी आवाज़ पूरे कमरे में गूँजनी चाहिए।",
        "loudness/too_high": "आवाज़ थोड़ी धीमी कीजिए; इतना चिल्लाने की ज़रूरत नहीं है।",
        "strength/too_low": "शब्दों में और ज़ोर डालिए; हर शब्द दिल से कहिए।",
        "strength/too_high": "ज़ोर थोड़ा कम कीजिए, ताकि आवाज़ सहज लगे।",
        "emotion/too_low": "भाव अभी साफ़ नहीं आया; बोलने से पहले उस पल को मन में महसूस कीजिए।",
        "pauses/missed_word": "“{word}” से ठीक पहले एक साँस का ठहराव लीजिए।",
        "rushed": "“{word}” को जल्दी में मत बोलिए; उसे पूरा वज़न दीजिए।",
        "flat": "भाव में पूरी तरह उतरिए; अभी आवाज़ आपकी रोज़ की बातचीत जैसी लग रही है।",
        "generic": "बहुत बढ़िया! अगली बार यही लाइनें बिल्कुल अलग अंदाज़ में आज़माइए।",
    },
}

# Praise for the strongest bar: one sentence, at most 15 words.
TEMPLATE_PRAISE: dict[str, dict[str, str]] = {
    "en-IN": {
        "pitch": "Your pitch suited the character really well.",
        "pace": "Your pacing fit the scene nicely.",
        "pauses": "Your pauses gave the lines real weight.",
        "loudness": "Your volume was just right for the moment.",
        "strength": "You put real conviction behind the words.",
        "emotion": "The feeling came through clearly.",
        "generic": "Good effort. You stayed with the scene all the way through.",
    },
    "ta-IN": {
        "pitch": "உங்கள் குரலின் சுருதி கதாபாத்திரத்துக்கு மிகப் பொருத்தமாக இருந்தது.",
        "pace": "உங்கள் பேச்சின் வேகம் காட்சிக்கு அழகாகப் பொருந்தியது.",
        "pauses": "உங்கள் இடைவெளிகள் வரிகளுக்கு நல்ல கனம் சேர்த்தன.",
        "loudness": "உங்கள் குரலின் சத்தம் அந்தத் தருணத்துக்குச் சரியாக இருந்தது.",
        "strength": "வார்த்தைகளை நம்பிக்கையோடும் அழுத்தத்தோடும் சொன்னீர்கள்.",
        "emotion": "உணர்வு தெளிவாக வெளிப்பட்டது.",
        "generic": "நல்ல முயற்சி! காட்சியோடு கடைசி வரை இணைந்திருந்தீர்கள்.",
    },
    "hi-IN": {
        "pitch": "आपकी आवाज़ का सुर किरदार पर बिल्कुल जँचा।",
        "pace": "आपकी रफ़्तार इस सीन के लिए एकदम सही थी।",
        "pauses": "आपके ठहरावों ने लाइनों में गहराई ला दी।",
        "loudness": "आपकी आवाज़ उस पल के लिए न ज़्यादा तेज़ थी, न ज़्यादा धीमी।",
        "strength": "आपने शब्दों को पूरे यक़ीन और ज़ोर से कहा।",
        "emotion": "भाव साफ़-साफ़ उभरकर आया।",
        "generic": "अच्छी कोशिश! आप आख़िर तक सीन में डूबे रहे।",
    },
}


def template_tips(facts: dict, language: str) -> dict:
    """Fallback {"praise": str, "tips": [str, ...]} built from fixed templates for every bar and side.
    Never raises for a known shape of facts; an unknown language falls back to English."""
    t = TEMPLATE_TIPS.get(language, TEMPLATE_TIPS["en-IN"])
    p = TEMPLATE_PRAISE.get(language, TEMPLATE_PRAISE["en-IN"])
    best = (facts.get("best_bar") or {}).get("bar")
    flat, misses = bool(facts.get("flat")), facts.get("misses") or []
    missed, rushed = _word(facts.get("missed_word")), [w for w in map(_word, facts.get("rushed_words") or []) if w]
    tips = [t["flat"]] if flat else []
    for m in misses:
        bar, side = m.get("bar"), m.get("side")
        if bar == "emotion":
            tip = None if flat else t["emotion/too_low"]    # the flat tip already asks for the feeling
        elif bar == "pauses" and missed:
            tip = t["pauses/missed_word"].replace("{word}", missed)
        else:
            tip = t.get(f"{bar}/{side}")
        if tip and tip not in tips:
            tips.append(tip)
    if rushed and len(tips) < 2:
        tips.append(t["rushed"].replace("{word}", rushed[0]))
    if (not misses and not flat or not tips) and len(tips) < 2:
        tips.append(t["generic"])                            # nothing to fix: invite another valid reading
    return {"praise": p.get(best, p["generic"]), "tips": tips[:2]}
