import base64
from types import SimpleNamespace

import pytest

from speech_synthesis_trial import gemini_speech_client, google_cloud_project
from speech_synthesis_trial.trial_lines import build_trial_clips


def answer_with(monkeypatch, status_code, content):
    sent_requests = []
    response = SimpleNamespace(
        status_code=status_code, ok=status_code == 200, text=str(content), json=lambda: content
    )
    monkeypatch.setattr(
        gemini_speech_client.requests, "post", lambda address, **options: sent_requests.append(options) or response
    )
    return sent_requests


def test_every_voice_speaks_both_lines_in_every_emotion():
    clips = build_trial_clips()
    assert len({clip.file_name for clip in clips}) == 50
    assert len({clip.voice for clip in clips}) == 5
    assert len({clip.voice_gender for clip in clips}) == 2
    assert len({(clip.language, clip.emotion) for clip in clips[:10]}) == 10


def test_sends_style_apart_from_text_and_decodes_audio(monkeypatch):
    audio_part = {"inlineData": {"data": base64.b64encode(b"audio").decode()}}
    sent_requests = answer_with(monkeypatch, 200, {"candidates": [{"content": {"parts": [audio_part]}}]})
    clip = build_trial_clips()[0]
    assert gemini_speech_client.synthesise_clip(clip, "key") == b"audio"
    sent_part = sent_requests[0]["json"]["contents"][0]["parts"][0]
    assert sent_part == {"text": clip.text, "speech_metadata": {"style": clip.style}}


@pytest.mark.parametrize(
    ("status_code", "expected_error"), [(429, gemini_speech_client.FreeLimitReached), (403, RuntimeError)]
)
def test_reports_refused_requests(monkeypatch, status_code, expected_error):
    answer_with(monkeypatch, status_code, "refused")
    with pytest.raises(expected_error):
        gemini_speech_client.synthesise_clip(build_trial_clips()[0], "key")


@pytest.mark.parametrize("billing_answer", ["True", ""])
def test_refuses_projects_that_could_be_billed(monkeypatch, billing_answer):
    monkeypatch.setattr(google_cloud_project, "run_gcloud", lambda *arguments: billing_answer)
    with pytest.raises(RuntimeError):
        google_cloud_project.require_free_project("project")
