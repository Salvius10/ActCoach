import base64, copy, io, json, subprocess, tempfile
from pathlib import Path
import pytest, soundfile as sf
from fastapi.testclient import TestClient
import engine, main, prompts, rounds, sarvam_api
from conftest import DIALOGUE, SCENE, synth, word_times

MIC_LINE = prompts.MIC_CHECK_LINES["en-IN"]
# No feeling words: with no emotion model nothing measures a feeling, so the app would reject them (E17).
TIPS = {"praise": "Your pauses gave the line real weight.", "tips": ["Pause before 'never' and let it land."]}
PUBLIC = {"scene_id", "language", "title", "setup", "character", "partner_line", "dialogue"}


# fixtures ---------------------------------------------------------------------------------------------------------

@pytest.fixture
def tmpdir_(monkeypatch, tmp_path):
    """Every TemporaryDirectory made by the app lands here, so tests can check nothing is left behind."""
    d = tmp_path / "server-tmp"
    d.mkdir()
    monkeypatch.setattr(tempfile, "tempdir", str(d))
    return d


@pytest.fixture
def client(monkeypatch, tmp_path, tmpdir_):
    monkeypatch.setattr(main, "SCENES", main.SceneStore())
    for name in ("TAKE_CAPS", "SCENE_CAPS", "MIC_CAPS"):
        monkeypatch.setattr(main, name, main.Caps(20, 400))
    monkeypatch.setattr(main, "MODEL", engine.EmotionModel(str(tmp_path / "missing.json")))
    return TestClient(main.app)


@pytest.fixture
def stt(monkeypatch):
    """Fake Saaras: returns the words set on it, and records what it was sent."""
    class STT:
        words, calls = [], []

        def __call__(self, wav, language):
            info = sf.info(wav)
            self.calls.append({"language": language, "sr": info.samplerate, "channels": info.channels})
            return copy.deepcopy(self.words)
    fake = STT()
    fake.calls = []
    monkeypatch.setattr(sarvam_api, "transcribe", fake)
    return fake


@pytest.fixture
def llm(monkeypatch):
    """Fake Sarvam 105B: scene -> SCENE, tips -> TIPS, unless a test sets `fail` or `replies`."""
    class LLM:
        calls, fail, replies = [], None, None

        def __call__(self, system, user, name, schema, think):
            self.calls.append(name)
            if self.replies:
                r = self.replies.pop(0)
                if isinstance(r, Exception):
                    raise r
                return r
            if self.fail:
                raise self.fail
            return copy.deepcopy(SCENE if name == "scene" else TIPS)
    fake = LLM()
    fake.calls = []
    monkeypatch.setattr(sarvam_api, "ask", fake)
    return fake


@pytest.fixture
def model_file(tmp_path):
    p = tmp_path / "emotion.json"
    p.write_text(json.dumps({"features": list(engine.SPREAD), "classes": engine.EMOTIONS, "mean": [0] * 6,
                             "scale": [1] * 6, "coef": [[0] * 6] * 5, "intercept": [2, 0, 0, 0, 0]}))  # leans angry
    return str(p)


def audio(tmp_path, words, name="u.wav", **kw) -> bytes:
    return Path(synth(tmp_path / name, words, **kw)).read_bytes()


@pytest.fixture
def baseline(client, stt, tmp_path) -> dict:
    stt.words = word_times(MIC_LINE)
    r = client.post("/api/mic-check", data={"language": "en-IN"},
                    files={"audio": ("mic.wav", audio(tmp_path, stt.words, "mic.wav"), "audio/wav")})
    assert r.status_code == 200, r.text
    return r.json()["baseline"]


@pytest.fixture
def scene_id(client) -> str:
    return main.SCENES.put(copy.deepcopy(SCENE), "en-IN")


def post_take(client, tmp_path, scene_id, baseline, words=None, data=None, headers=None, **kw):
    data = data if data is not None else audio(tmp_path, words or word_times(DIALOGUE), "take.wav", f0=(150, 240), amp=.5, **kw)
    return client.post("/api/takes", headers=headers or {},
                       data={"scene_id": scene_id, "baseline": baseline if isinstance(baseline, str) else json.dumps(baseline)},
                       files={"audio": ("take.wav", data, "audio/wav")})


def is_error(r, code: str) -> bool:
    body = r.json()
    assert set(body) == {"error", "message"} and body["message"], body
    assert r.status_code == main.ERRORS[code][0], (r.status_code, body)
    return body["error"] == code


# health -----------------------------------------------------------------------------------------------------------

def test_health_without_model(client):
    assert client.get("/api/health").json() == {"ok": True, "emotion_model": False}


def test_health_with_model(client, monkeypatch, model_file):
    monkeypatch.setattr(main, "MODEL", engine.EmotionModel(model_file))
    assert client.get("/api/health").json() == {"ok": True, "emotion_model": True}


def test_cors_allows_frontend(client):
    r = client.options("/api/scenes", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"})
    assert r.headers.get("access-control-allow-origin") == "http://localhost:3000"


# mic check --------------------------------------------------------------------------------------------------------

def test_mic_check(baseline, stt, tmpdir_):
    assert set(baseline) == {"language", "rate", "pause_share", "features"}
    assert baseline["language"] == "en-IN" and baseline["rate"] > 0 and 0 <= baseline["pause_share"] <= 1
    assert set(baseline["features"]) == set(engine.SPREAD)
    assert stt.calls == [{"language": "en-IN", "sr": 16000, "channels": 1}]     # converted before STT
    assert list(tmpdir_.iterdir()) == []


def test_mic_check_wrong_line_warns(client, stt, tmp_path):
    stt.words = word_times("Completely different words that are not the line at all today")
    r = client.post("/api/mic-check", data={"language": "en-IN"},
                    files={"audio": ("mic.wav", audio(tmp_path, stt.words), "audio/wav")})
    assert r.status_code == 200 and r.json()["warnings"] == [rounds.OTHER_LINE]


def test_mic_check_errors(client, stt, tmp_path, monkeypatch):
    files = lambda: {"audio": ("mic.wav", audio(tmp_path, word_times(MIC_LINE)), "audio/wav")}
    assert is_error(client.post("/api/mic-check", data={"language": "fr-FR"}, files=files()), "BAD_REQUEST")
    stt.words = []
    assert is_error(client.post("/api/mic-check", data={"language": "en-IN"}, files=files()), "NOT_ENOUGH_SPEECH")
    monkeypatch.setattr(sarvam_api, "transcribe", lambda *a: (_ for _ in ()).throw(TimeoutError()))
    assert is_error(client.post("/api/mic-check", data={"language": "en-IN"}, files=files()), "BUSY")


# scenes -----------------------------------------------------------------------------------------------------------

def test_scene_hides_styles(client, llm):
    r = client.post("/api/scenes", json={"language": "en-IN", "mood": "betrayed friend"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == PUBLIC and "styles" not in r.text
    assert body["language"] == "en-IN" and body["dialogue"] == DIALOGUE and llm.calls == ["scene"]
    assert len(main.SCENES.get(body["scene_id"])["scene"]["styles"]) == 2       # kept on the server


def test_scene_llm_down_uses_fallback(client, llm, monkeypatch):
    llm.fail = ConnectionError("network down")
    used = []
    real = prompts.fallback_scene
    monkeypatch.setattr(prompts, "fallback_scene", lambda lang, mood=None: used.append(lang) or real(lang, mood))
    r = client.post("/api/scenes", json={"language": "ta-IN"})
    assert r.status_code == 200 and set(r.json()) == PUBLIC                     # never BUSY
    assert llm.calls == ["scene", "scene"] and used == ["ta-IN"]                # one retry, then fallback


def test_scene_bad_json_then_ok(client, llm):
    llm.replies = [json.JSONDecodeError("runaway whitespace", "   ", 3), copy.deepcopy(SCENE)]
    r = client.post("/api/scenes", json={"language": "en-IN"})
    assert r.status_code == 200 and r.json()["title"] == SCENE["title"] and llm.calls == ["scene", "scene"]


def test_scene_invalid_twice_uses_fallback(client, llm):
    llm.replies = [{"title": "no styles"}, {**SCENE, "styles": []}]
    r = client.post("/api/scenes", json={"language": "en-IN"})
    assert r.status_code == 200 and set(r.json()) == PUBLIC and llm.calls == ["scene", "scene"]


def test_scene_checked_for_its_language(client, llm, monkeypatch):
    seen = []
    monkeypatch.setattr(prompts, "check_scene", lambda raw, language=None: seen.append(language) or raw)
    assert client.post("/api/scenes", json={"language": "hi-IN", "mood": "  "}).status_code == 200
    assert seen == ["hi-IN"]


def test_scene_bad_requests(client, llm):
    assert is_error(client.post("/api/scenes", json={"language": "fr-FR"}), "BAD_REQUEST")
    assert is_error(client.post("/api/scenes", json={"language": "en-IN", "mood": "x" * 101}), "BAD_REQUEST")
    assert is_error(client.post("/api/scenes", json={}), "BAD_REQUEST")
    assert is_error(client.post("/api/scenes", content=b"not json", headers={"content-type": "application/json"}), "BAD_REQUEST")
    assert llm.calls == []


def test_scene_limit(client, llm, monkeypatch):
    monkeypatch.setattr(main, "SCENE_CAPS", main.Caps(1, 400))
    assert client.post("/api/scenes", json={"language": "en-IN"}).status_code == 200
    assert is_error(client.post("/api/scenes", json={"language": "en-IN"}), "LIMIT_REACHED")
    assert llm.calls == ["scene"]


# cue --------------------------------------------------------------------------------------------------------------

def test_cue_cached(client, scene_id, monkeypatch):
    calls = []
    monkeypatch.setattr(sarvam_api, "speak", lambda text, lang: calls.append((text, lang)) or b"RIFF-fake-wav")
    for _ in range(2):
        r = client.get(f"/api/scenes/{scene_id}/cue")
        assert r.status_code == 200 and r.content == b"RIFF-fake-wav" and r.headers["content-type"] == "audio/wav"
    assert calls == [(SCENE["partner_line"], "en-IN")]


def test_cue_errors(client, scene_id, monkeypatch):
    monkeypatch.setattr(sarvam_api, "speak", lambda *a: (_ for _ in ()).throw(RuntimeError("tts 500")))
    assert is_error(client.get(f"/api/scenes/{scene_id}/cue"), "BUSY")
    assert is_error(client.get("/api/scenes/nope/cue"), "SCENE_EXPIRED")


# takes ------------------------------------------------------------------------------------------------------------

def test_take_delivery_score(client, stt, llm, baseline, scene_id, tmp_path, tmpdir_):
    stt.words = word_times(DIALOGUE)
    r = post_take(client, tmp_path, scene_id, baseline)
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == {"score_name", "total", "flat", "style", "bars", "praise", "tips", "words", "better_take", "warnings"}
    assert body["score_name"] == "Delivery score" and "emotion" not in body["bars"]
    assert set(body["bars"]) == {"pitch", "pace", "pauses", "loudness", "strength"}
    for b in body["bars"].values():
        assert b["of"] == 10 and 0 <= b["got"] <= 10 and b["side"] in ("ok", "too_low", "too_high")
    assert isinstance(body["total"], int) and 0 <= body["total"] <= 100 and body["flat"] is False
    assert body["style"] in ("bitter rage", "quiet grief")
    assert body["praise"] == TIPS["praise"] and body["tips"] == TIPS["tips"] and body["warnings"] == []
    assert body["words"] == stt.words
    wav = sf.read(io.BytesIO(base64.b64decode(body["better_take"])))
    assert wav[1] == 16000 and len(wav[0]) > 16000
    assert llm.calls == ["tips"] and list(tmpdir_.iterdir()) == []


def test_take_performance_score(client, stt, llm, baseline, scene_id, tmp_path, monkeypatch, model_file):
    monkeypatch.setattr(main, "MODEL", engine.EmotionModel(model_file))
    stt.words = word_times(DIALOGUE)
    body = post_take(client, tmp_path, scene_id, baseline).json()
    assert body["score_name"] == "Performance score" and body["bars"]["emotion"]["of"] == 50


def test_take_fallbacks(client, stt, llm, baseline, scene_id, tmp_path, monkeypatch):
    stt.words = word_times(DIALOGUE)
    llm.fail = json.JSONDecodeError("bad", "", 0)
    monkeypatch.setattr(engine, "better_take", lambda *a: (_ for _ in ()).throw(RuntimeError("praat")))
    r = post_take(client, tmp_path, scene_id, baseline)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["better_take"] is None and body["praise"] and 1 <= len(body["tips"]) <= 2   # template tips


def test_take_tips_naming_a_feeling_are_retried(client, stt, llm, baseline, scene_id, tmp_path):
    """E17: Delivery mode measures no feeling, so a note naming one gets one retry."""
    stt.words = word_times(DIALOGUE)
    llm.replies = [{"praise": "Good pace.", "tips": ["Add more pauses so the sadness isn't clear yet."]}, copy.deepcopy(TIPS)]
    body = post_take(client, tmp_path, scene_id, baseline).json()
    assert llm.calls == ["tips", "tips"] and body["praise"] == TIPS["praise"] and body["tips"] == TIPS["tips"]


def test_take_tips_still_naming_a_feeling_are_swapped(client, stt, llm, baseline, scene_id, tmp_path):
    """After the retry, notes that still name a feeling are replaced by template wording; clean ones stay."""
    stt.words = word_times(DIALOGUE)
    tainted = {"praise": "Your regret came through.", "tips": ["Lower your pitch so the defeat lands.", "Pause before 'never'."]}
    llm.replies = [copy.deepcopy(tainted), copy.deepcopy(tainted)]
    body = post_take(client, tmp_path, scene_id, baseline).json()
    assert llm.calls == ["tips", "tips"] and body["tips"] == ["Pause before 'never'."]
    assert body["praise"] in prompts.TEMPLATE_PRAISE["en-IN"].values()
    assert prompts.feeling_words([body["praise"], *body["tips"]]) == []


def test_take_maps_pause_word(client, stt, llm, baseline, scene_id, tmp_path, monkeypatch):
    """Step 6: the scripted pause word is found in the transcript even when the actor repeats a word."""
    seen = []
    real = engine.score
    monkeypatch.setattr(engine, "score", lambda styles, *a: seen.append(styles) or real(styles, *a))
    stt.words = word_times("You you promised you would come back for me and you never did")
    assert post_take(client, tmp_path, scene_id, baseline, words=stt.words).status_code == 200
    assert [s["pause_before_word"] for s in seen[0]] == [11, None]              # 10 -> 11, -1 -> None
    assert SCENE["styles"][0]["pause_before_word"] == 10                        # the stored scene is untouched


def test_take_clipped_warns(client, stt, llm, baseline, scene_id, tmp_path):
    stt.words = word_times(DIALOGUE)
    body = post_take(client, tmp_path, scene_id, baseline, data=audio(tmp_path, stt.words, "loud.wav", amp=3)).json()
    assert rounds.CLIPPED in body["warnings"]


def test_take_not_enough_speech(client, stt, llm, baseline, scene_id, tmp_path, tmpdir_):
    stt.words = [{"text": "You", "start": .3, "end": .6}, {"text": "promised", "start": None, "end": None}]
    assert is_error(post_take(client, tmp_path, scene_id, baseline), "NOT_ENOUGH_SPEECH")
    stt.words = []
    assert is_error(post_take(client, tmp_path, scene_id, baseline), "NOT_ENOUGH_SPEECH")
    assert list(tmpdir_.iterdir()) == [] and llm.calls == []


def test_take_different_lines(client, stt, llm, baseline, scene_id, tmp_path, tmpdir_):
    stt.words = word_times("The weather is lovely today in the garden by the lake")
    assert is_error(post_take(client, tmp_path, scene_id, baseline), "DIFFERENT_LINES")
    assert list(tmpdir_.iterdir()) == []


def test_take_scene_expired(client, stt, baseline, scene_id, tmp_path):
    assert is_error(post_take(client, tmp_path, "no-such-scene", baseline), "SCENE_EXPIRED")
    main.SCENES.ttl = 0                                                         # every scene is now past its 2 h
    assert is_error(post_take(client, tmp_path, scene_id, baseline), "SCENE_EXPIRED")


def test_take_busy(client, stt, baseline, scene_id, tmp_path, monkeypatch, tmpdir_):
    monkeypatch.setattr(sarvam_api, "transcribe", lambda *a: (_ for _ in ()).throw(ConnectionError()))
    assert is_error(post_take(client, tmp_path, scene_id, baseline), "BUSY")
    assert list(tmpdir_.iterdir()) == []


def test_take_new_mic_check(client, stt, baseline, scene_id, tmp_path):
    assert is_error(post_take(client, tmp_path, scene_id, {**baseline, "language": "ta-IN"}), "NEW_MIC_CHECK")
    assert len(stt.calls) == 1                                                  # only the mic check reached STT


def test_take_file_too_large(client, stt, baseline, scene_id, tmp_path):
    assert is_error(post_take(client, tmp_path, scene_id, baseline, data=b"\0" * (rounds.MAX_BYTES + 1)), "FILE_TOO_LARGE")
    assert is_error(post_take(client, tmp_path, scene_id, baseline, data=b"\0" * (6 * 1024 * 1024)), "FILE_TOO_LARGE")
    assert len(stt.calls) == 1


def test_take_unreadable_audio(client, stt, baseline, scene_id, tmp_path, tmpdir_):
    assert is_error(post_take(client, tmp_path, scene_id, baseline, data=b"definitely not audio"), "BAD_REQUEST")
    assert is_error(post_take(client, tmp_path, scene_id, baseline, data=b""), "BAD_REQUEST")
    assert list(tmpdir_.iterdir()) == []


@pytest.mark.parametrize("change", [
    lambda b: "not json", lambda b: "[]", lambda b: {k: v for k, v in b.items() if k != "features"},
    lambda b: {**b, "language": "fr-FR"}, lambda b: {**b, "rate": 0}, lambda b: {**b, "rate": -3},
    lambda b: {**b, "rate": "fast"}, lambda b: {**b, "pause_share": 1.5}, lambda b: {**b, "pause_share": -.1},
    lambda b: {**b, "features": {**b["features"], "extra": 1.0}},
    lambda b: {**b, "features": dict(list(b["features"].items())[:5])},
    lambda b: {**b, "features": {**b["features"], engine.F0: "high"}},
    lambda b: json.dumps(b).replace(str(b["rate"]), "NaN"),
    lambda b: json.dumps(b).replace(str(b["rate"]), "Infinity"),
])
def test_take_bad_baseline(client, stt, baseline, scene_id, tmp_path, change):
    assert is_error(post_take(client, tmp_path, scene_id, change(baseline)), "BAD_REQUEST")
    assert len(stt.calls) == 1


def test_take_missing_fields(client, baseline, scene_id, tmp_path):
    wav = audio(tmp_path, word_times(DIALOGUE))
    r = client.post("/api/takes", data={"baseline": json.dumps(baseline)}, files={"audio": ("t.wav", wav, "audio/wav")})
    assert is_error(r, "BAD_REQUEST") and "scene_id" in r.json()["message"]
    r = client.post("/api/takes", data={"scene_id": scene_id, "baseline": json.dumps(baseline)})
    assert is_error(r, "BAD_REQUEST") and "audio" in r.json()["message"]


def test_take_limits(client, baseline, scene_id, tmp_path, monkeypatch):
    monkeypatch.setattr(rounds, "run_take", lambda *a: {"ok": True})            # caps only; skip the pipeline
    monkeypatch.setattr(main, "TAKE_CAPS", main.Caps(per_hour=1, per_day=2))
    ip = lambda a: {"X-Forwarded-For": f"{a}, 10.0.0.1"}
    assert post_take(client, tmp_path, scene_id, baseline, headers=ip("1.1.1.1")).status_code == 200
    assert is_error(post_take(client, tmp_path, scene_id, baseline, headers=ip("1.1.1.1")), "LIMIT_REACHED")
    assert post_take(client, tmp_path, scene_id, baseline, headers=ip("2.2.2.2")).status_code == 200
    assert is_error(post_take(client, tmp_path, scene_id, baseline, headers=ip("3.3.3.3")), "LIMIT_REACHED")  # day


def test_crash_is_json_with_cors(client, baseline, scene_id, tmp_path, monkeypatch):
    monkeypatch.setattr(rounds, "run_take", lambda *a: 1 / 0)
    r = post_take(client, tmp_path, scene_id, baseline, headers={"Origin": "http://localhost:3000"})
    assert is_error(r, "SERVER_ERROR") and r.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_mic_check_limit(client, stt, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "MIC_CAPS", main.Caps(1, 400))
    stt.words = word_times(MIC_LINE)
    post = lambda: client.post("/api/mic-check", data={"language": "en-IN"},
                               files={"audio": ("m.wav", audio(tmp_path, stt.words), "audio/wav")})
    assert post().status_code == 200 and is_error(post(), "LIMIT_REACHED")


# browser formats --------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("ext,codec,mime", [("webm", "libopus", "audio/webm"), ("mp4", "aac", "audio/mp4")])
def test_take_browser_formats(client, stt, llm, baseline, scene_id, tmp_path, ext, codec, mime):
    stt.words = word_times(DIALOGUE)
    src, dst = synth(tmp_path / "s.wav", stt.words, f0=(150, 240), amp=.5), tmp_path / f"take.{ext}"
    enc = subprocess.run([engine.FFMPEG, "-y", "-loglevel", "error", "-i", src, "-c:a", codec, str(dst)], capture_output=True)
    if enc.returncode:
        pytest.skip(f"this ffmpeg build cannot encode {codec}")
    r = client.post("/api/takes", data={"scene_id": scene_id, "baseline": json.dumps(baseline)},
                    files={"audio": (f"take.{ext}", dst.read_bytes(), mime)})
    assert r.status_code == 200, r.text
    assert stt.calls[-1] == {"language": "en-IN", "sr": 16000, "channels": 1}
