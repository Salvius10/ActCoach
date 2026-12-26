"""FastAPI routes, in-memory scene store and usage caps (BUILD.md sections 5 and 10).

Run one process only (`--workers 1`): scenes and counts live in this process's memory.
"""
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
try:                                     # .env must be loaded before sarvam_api reads SARVAM_API_KEY at import
    from dotenv import load_dotenv
    load_dotenv(HERE / ".env")
except ImportError:
    pass

import logging, threading, time, traceback, uuid
from collections import deque
from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
import engine, rounds, sarvam_api
from rounds import AppError

log = logging.getLogger("main")
ERRORS = {
    "NOT_ENOUGH_SPEECH": (422, "We couldn't hear you clearly. Move closer and try again."),
    "DIFFERENT_LINES": (422, "That didn't match the dialogue. Read the lines on screen."),
    "SCENE_EXPIRED": (404, "This scene has expired. Pick a new one."),
    "BUSY": (503, "Our voice service is busy. Try again in a moment."),
    "LIMIT_REACHED": (429, "You've reached the limit for now. Come back in an hour."),
    "NEW_MIC_CHECK": (422, "Do a quick mic check in this language first."),
    "FILE_TOO_LARGE": (413, "That recording is too long. Keep it under 25 seconds."),
    "BAD_REQUEST": (400, "Something in that request was missing or invalid."),
    "SERVER_ERROR": (500, "Something went wrong on our side. Try again."),
}
PUBLIC = ("title", "setup", "character", "partner_line", "dialogue")      # never `styles`


class SceneStore:
    """scene_id -> {"scene" (with hidden styles), "language", "cue" (wav bytes or None), "at"}; 2 h TTL."""
    def __init__(self, ttl: float = 2 * 3600):
        self.ttl, self.items, self.lock = ttl, {}, threading.Lock()

    def put(self, scene: dict, language: str) -> str:
        sid, now = uuid.uuid4().hex, time.time()
        with self.lock:
            self.items = {k: v for k, v in self.items.items() if now - v["at"] < self.ttl}
            self.items[sid] = {"scene": scene, "language": language, "cue": None, "at": now}
        return sid

    def get(self, sid: str) -> dict:
        with self.lock:
            rec = self.items.get(sid)
            if rec is None or time.time() - rec["at"] >= self.ttl:
                self.items.pop(sid, None)
                raise AppError("SCENE_EXPIRED")
            return rec

    def set_cue(self, sid: str, wav: bytes) -> None:
        with self.lock:
            if sid in self.items:
                self.items[sid]["cue"] = wav


class Caps:
    """Rounds per IP per rolling hour and in total per rolling day, in memory."""
    def __init__(self, per_hour: int, per_day: int):
        self.per_hour, self.per_day, self.lock = per_hour, per_day, threading.Lock()
        self.ips: dict[str, deque] = {}
        self.day: deque = deque()

    def spend(self, ip: str) -> None:
        now = time.time()
        with self.lock:
            while self.day and now - self.day[0] >= 86400:
                self.day.popleft()
            if len(self.ips) > 5000:
                self.ips = {k: q for k, q in self.ips.items() if q and now - q[-1] < 3600}
            q = self.ips.setdefault(ip, deque())
            while q and now - q[0] >= 3600:
                q.popleft()
            if len(q) >= self.per_hour or len(self.day) >= self.per_day:
                raise AppError("LIMIT_REACHED")
            q.append(now)
            self.day.append(now)


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


PER_HOUR, PER_DAY = _env_int("ROUNDS_PER_VISITOR_HOUR", 20), _env_int("ROUNDS_PER_DAY", 400)
SCENES = SceneStore()
TAKE_CAPS, SCENE_CAPS, MIC_CAPS = Caps(PER_HOUR, PER_DAY), Caps(PER_HOUR, PER_DAY), Caps(PER_HOUR, PER_DAY)
MODEL = engine.EmotionModel(str(HERE / "model" / "emotion.json"))   # no file: "Delivery score" mode

app = FastAPI(title="Voice Acting Coach")


def fail(code: str, message: str | None = None) -> JSONResponse:
    status, default = ERRORS[code]
    return JSONResponse({"error": code, "message": message or default}, status_code=status)


@app.exception_handler(AppError)
def _app_error(_: Request, e: AppError) -> JSONResponse:
    return fail(e.code, e.message)


@app.exception_handler(RequestValidationError)
def _invalid(_: Request, e: RequestValidationError) -> JSONResponse:
    err = e.errors()[0] if e.errors() else {}
    where = ".".join(str(p) for p in err.get("loc", ()) if isinstance(p, str) and p not in ("body", "query", "path"))
    where = where or "request body"
    return fail("BAD_REQUEST", f"Invalid or missing {where}: {err.get('msg', 'invalid value')}.")


@app.middleware("http")
async def _guard(request: Request, call_next):
    """Refuse huge bodies before parsing them; turn any crash into the JSON error shape (CORS still applies)."""
    size = request.headers.get("content-length", "")
    if size.isdigit() and int(size) > rounds.MAX_BYTES + 64 * 1024:
        return fail("FILE_TOO_LARGE")
    try:
        return await call_next(request)
    except Exception as e:                       # log the stack only: messages could carry user text
        log.error("unhandled %s on %s\n%s", type(e).__name__, request.url.path, "".join(traceback.format_tb(e.__traceback__)))
        return fail("SERVER_ERROR")


app.add_middleware(CORSMiddleware, allow_methods=["GET", "POST"], allow_headers=["*"],
                   allow_origins=[o.strip() for o in os.environ.get("ALLOWED_ORIGIN", "http://localhost:3000").split(",") if o.strip()])


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return fwd or (request.client.host if request.client else "unknown")


def read_upload(audio: UploadFile) -> bytes:
    return rounds.check_size(audio.file.read(rounds.MAX_BYTES + 1))


class SceneIn(BaseModel):
    language: str
    mood: str | None = Field(None, max_length=100)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "emotion_model": MODEL.m is not None}


@app.post("/api/mic-check")
def mic_check(request: Request, audio: UploadFile = File(...), language: str = Form(...)) -> dict:
    rounds.check_language(language)
    data = read_upload(audio)
    MIC_CAPS.spend(client_ip(request))
    return rounds.run_mic_check(data, language)


@app.post("/api/scenes")
def new_scene(body: SceneIn, request: Request) -> dict:
    language = rounds.check_language(body.language)
    SCENE_CAPS.spend(client_ip(request))
    scene = rounds.make_scene(language, (body.mood or "").strip() or None)
    sid = SCENES.put(scene, language)
    return {"scene_id": sid, "language": language, **{k: scene[k] for k in PUBLIC}}


@app.get("/api/scenes/{scene_id}/cue")
def cue(scene_id: str) -> Response:
    rec = SCENES.get(scene_id)
    wav = rec["cue"]
    if wav is None:
        try:
            wav = sarvam_api.speak(rec["scene"]["partner_line"], rec["language"])
        except Exception as e:
            log.warning("speak failed: %s", type(e).__name__)
            raise AppError("BUSY") from None
        SCENES.set_cue(scene_id, wav)
    return Response(wav, media_type="audio/wav", headers={"Cache-Control": "private, max-age=7200"})


@app.post("/api/takes")
def takes(request: Request, audio: UploadFile = File(...), scene_id: str = Form(...), baseline: str = Form(...)) -> dict:
    rec = SCENES.get(scene_id)
    base = rounds.parse_baseline(baseline)
    if base["language"] != rec["language"]:
        raise AppError("NEW_MIC_CHECK")
    data = read_upload(audio)
    TAKE_CAPS.spend(client_ip(request))
    return rounds.run_take(data, rec["scene"], rec["language"], base, MODEL)
