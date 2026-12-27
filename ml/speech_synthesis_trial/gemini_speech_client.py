import base64

import requests

from speech_synthesis_trial.trial_lines import TrialClip

MODEL_NAME = "gemini-3.8-flash-tts"
SERVICE_ADDRESS = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL_NAME}:generateContent"
TIMEOUT_SECONDS = 120


class FreeLimitReached(Exception):
    pass


def build_request(clip: TrialClip) -> dict:
    return {
        "contents": [
            {"role": "user", "parts": [{"text": clip.text, "speech_metadata": {"style": clip.style}}]}
        ],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"voice": clip.voice}},
        },
    }


def synthesise_clip(clip: TrialClip, api_key: str) -> bytes:
    response = requests.post(
        SERVICE_ADDRESS,
        headers={"x-goog-api-key": api_key},
        json=build_request(clip),
        timeout=TIMEOUT_SECONDS,
    )
    if response.status_code == requests.codes.too_many_requests:
        raise FreeLimitReached(response.text[:500])
    if not response.ok:
        raise RuntimeError(f"Gemini refused {clip.file_name}: {response.status_code} {response.text[:500]}")
    return base64.b64decode(response.json()["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
