"""One take, one mic check and one scene, from start to finish (BUILD.md section 5).

Sarvam and prompts are called through their modules (sarvam_api.ask, prompts.check_scene, ...) so tests can
monkeypatch them. Never log audio, transcripts or the key: failures are logged by exception type only.
"""
import base64, logging, math, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Annotated, Literal
from pydantic import BaseModel, Field, ValidationError, field_validator
import engine, prompts, sarvam_api

log = logging.getLogger("rounds")
MAX_BYTES = 5 * 1024 * 1024
LANGUAGES = tuple(prompts.LANGUAGE_NAMES)
CLIPPED = "Your mic is distorting. Hold the phone a little further away."
OTHER_LINE = "That didn't sound like the line on screen. Redo the mic check reading the line shown, for a better baseline."


class AppError(Exception):
    """A failure the user can act on. main.py turns the code into an HTTP status and message."""
    def __init__(self, code: str, message: str | None = None):
        super().__init__(code)
        self.code, self.message = code, message


Finite = Annotated[float, Field(strict=True, allow_inf_nan=False)]


class Baseline(BaseModel):
    """The mic-check result the browser keeps and sends back with every take. Extra top-level keys are ignored."""
    language: Literal["en-IN", "ta-IN", "hi-IN"]
    rate: Annotated[float, Field(strict=True, allow_inf_nan=False, gt=0)]
    pause_share: Annotated[float, Field(strict=True, allow_inf_nan=False, ge=0, le=1)]
    features: dict[str, Finite]

    @field_validator("features")
    @classmethod
    def _six(cls, v: dict) -> dict:
        if set(v) != set(engine.SPREAD):
            raise ValueError(f"must have exactly these keys: {', '.join(engine.SPREAD)}")
        return v


def check_language(language: str) -> str:
    if language not in LANGUAGES:
        raise AppError("BAD_REQUEST", f"Unsupported language. Use one of: {', '.join(LANGUAGES)}.")
    return language


def check_size(data: bytes) -> bytes:
    if len(data) > MAX_BYTES:
        raise AppError("FILE_TOO_LARGE")
    if not data:
        raise AppError("BAD_REQUEST", "No recording was received. Record again.")
    return data


def parse_baseline(text: str) -> dict:
    try:
        return Baseline.model_validate_json(text).model_dump()
    except ValidationError as e:
        err = e.errors()[0]
        where = ".".join(str(p) for p in err["loc"]) or "baseline"
        raise AppError("BAD_REQUEST", f"Invalid baseline ({where}: {err['msg']}). Do the mic check again.") from None


def _wav(data: bytes, tmp: str) -> str:
    src, wav = str(Path(tmp) / "upload"), str(Path(tmp) / "take.wav")
    Path(src).write_bytes(check_size(data))
    try:
        engine.to_wav(src, wav)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError):
        raise AppError("BAD_REQUEST", "We couldn't read that recording. Record it again.") from None
    return wav


def _transcribe(wav: str, language: str) -> list[dict]:
    try:
        return sarvam_api.transcribe(wav, language)
    except Exception as e:                                  # STT, network, timeout: all the same to the user
        log.warning("transcribe failed: %s", type(e).__name__)
        raise AppError("BUSY") from None


def _measure(wav: str, words: list[dict]) -> dict:
    try:
        take = engine.measure(wav, words)
    except ValueError as e:
        if str(e) == "NOT_ENOUGH_SPEECH":
            raise AppError("NOT_ENOUGH_SPEECH") from None
        raise
    # Unvoiced or near-silent audio can give NaN features, which would silently score as "ok".
    if not all(math.isfinite(take["features"][k]) for k in engine.SPREAD) or not math.isfinite(take["rate"]):
        raise AppError("NOT_ENOUGH_SPEECH")
    return take


def run_mic_check(data: bytes, language: str) -> dict:
    check_language(language)
    with tempfile.TemporaryDirectory(prefix="mic-", ignore_cleanup_errors=True) as tmp:
        wav = _wav(data, tmp)
        words = _transcribe(wav, language)
        take = _measure(wav, words)
    warnings = [] if engine.same_lines(prompts.MIC_CHECK_LINES[language], words) >= .5 else [OTHER_LINE]
    if take["clipped"]:
        warnings.append(CLIPPED)
    baseline = {"language": language, "rate": float(take["rate"]), "pause_share": float(take["pause_share"]),
                "features": {k: float(take["features"][k]) for k in engine.SPREAD}}
    return {"baseline": baseline, "warnings": warnings}


def make_scene(language: str, mood: str | None = None) -> dict:
    """LLM scene, checked; retry once; then a bundled fallback. Never fails because of the LLM."""
    system, user = prompts.scene_messages(language, mood)
    for attempt in (1, 2):
        try:  # bad JSON (runaway whitespace), ValueError from check_scene, SDK and network errors all retry
            raw = sarvam_api.ask(system, user, "scene", sarvam_api.SCENE, True)
            return prompts.check_scene(prompts.repair_scene(raw), language)
        except Exception as e:
            log.warning("scene attempt %d failed: %s", attempt, type(e).__name__)
    return prompts.fallback_scene(language, mood)


def _tips(language: str, facts: dict) -> dict:
    """LLM wording for the measured facts. A note that names an unmeasured feeling gets one retry, told which words
    to drop; after that, those notes are swapped for templates (E17). Any other failure: templates."""
    try:
        system, user = prompts.tips_messages(language, facts)
        raw = sarvam_api.ask(system, user, "tips", sarvam_api.TIPS, False)
        try:
            return prompts.check_tips(raw, facts)
        except prompts.FeelingWords as e:
            log.info("tips named %d feeling word(s), asking again", len(e.words))
            raw = sarvam_api.ask(system, user + prompts.feelings_retry_note(e.words), "tips", sarvam_api.TIPS, False)
            return prompts.clean_tips(raw, facts, language)
    except Exception as e:
        log.warning("tips failed, using templates: %s", type(e).__name__)
        return prompts.template_tips(facts, language)


def _better(wav: str, words: list[dict], style: dict, d: dict, out: str) -> str | None:
    try:
        engine.better_take(wav, words, engine.plan_edits(style, d), out)
        return base64.b64encode(Path(out).read_bytes()).decode("ascii")
    except Exception as e:
        log.warning("better take failed: %s", type(e).__name__)
        return None


def run_take(data: bytes, scene: dict, language: str, baseline: dict, model: engine.EmotionModel) -> dict:
    """BUILD.md section 5, "One take", steps 1-9."""
    with tempfile.TemporaryDirectory(prefix="take-", ignore_cleanup_errors=True) as tmp:
        wav = _wav(data, tmp)                                                       # 1
        words = _transcribe(wav, language)                                          # 2
        if len(engine.timed(words)) < 2:      # silence: say so, rather than "different lines"
            raise AppError("NOT_ENOUGH_SPEECH")
        if engine.same_lines(scene["dialogue"], words) < .5:                        # 3
            raise AppError("DIFFERENT_LINES")
        take = _measure(wav, words)                                                 # 4
        d = engine.dials(take, baseline)
        emo = model.predict(take["features"])                                       # 5: raw features
        styles = []                                                                 # 6
        for s in scene["styles"]:
            i = s.get("pause_before_word")
            styles.append({**s, "pause_before_word": engine.spoken_index(
                scene["dialogue"], words, None if i is None or i < 0 else i)})
        result = engine.score(styles, d, emo, words)                                # 7
        style = next(s for s in styles if s["name"] == result["style"])
        facts = prompts.tip_facts(scene, result, words)
        with ThreadPoolExecutor(2) as pool:                                         # 8, 9
            tips = pool.submit(_tips, language, facts)
            better = pool.submit(_better, wav, words, style, d, str(Path(tmp) / "better.wav"))
            tips, better = tips.result(), better.result()
    warnings = [CLIPPED] if take["clipped"] else []
    return {"score_name": "Delivery score" if emo is None else "Performance score", "total": result["total"],
            "flat": result["flat"], "style": result["style"], "bars": result["bars"],
            "praise": tips["praise"], "tips": tips["tips"],
            "words": [{"text": w["text"], "start": w["start"], "end": w["end"]} for w in words],
            "better_take": better, "warnings": warnings}
