from datetime import datetime
from enum import StrEnum
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class Emotion(StrEnum):
    ANGRY = "angry"
    HAPPY = "happy"
    SAD = "sad"
    FEAR = "fear"
    NEUTRAL = "neutral"


class Language(StrEnum):
    HINDI = "hi-IN"
    TAMIL = "ta-LK"


class Gender(StrEnum):
    FEMALE = "female"
    MALE = "male"


class DatasetRole(StrEnum):
    TRAINING = "training"
    EXTERNAL_TEST = "external_test"


class ExclusionReason(StrEnum):
    UNUSED_EMOTION = "unused_emotion"
    TOO_SHORT = "too_short"
    DUPLICATE_AUDIO = "duplicate_audio"


class FrozenModel(BaseModel):
    model_config = ConfigDict(frozen=True)


class KaggleLocation(FrozenModel):
    platform: Literal["kaggle"] = "kaggle"
    repository: str
    version: int
    archive_sha256: str
    archive_bytes: int


class HuggingFaceLocation(FrozenModel):
    platform: Literal["hugging_face"] = "hugging_face"
    repository: str
    revision: str
    file_patterns: tuple[str, ...]


class DatasetSource(FrozenModel):
    name: str
    title: str
    language: Language
    role: DatasetRole
    page_url: str
    licence: str
    location: Annotated[KaggleLocation | HuggingFaceLocation, Field(discriminator="platform")]
    expected_audio_files: int


class DatasetProvenance(FrozenModel):
    source: DatasetSource
    obtained_at: datetime
    audio_files: int


class SourceClip(FrozenModel):
    dataset: str
    language: Language
    role: DatasetRole
    speaker_id: str
    gender: Gender | None
    original_emotion: str
    emotion: Emotion | None
    recording_name: str
    source_file: Path


class ProcessedClip(FrozenModel):
    clip_id: str
    dataset: str
    language: Language
    role: DatasetRole
    speaker_id: str
    gender: Gender | None
    emotion: Emotion
    processed_file: str
    processed_audio_sha256: str
    processed_seconds: float
    source_file: str
    source_file_sha256: str
    source_sample_rate: int
    source_channels: int
    source_seconds: float


class ExcludedClip(FrozenModel):
    dataset: str
    speaker_id: str
    original_emotion: str
    source_file: str
    reason: ExclusionReason
    detail: str


class PreprocessingResult(FrozenModel):
    processed: tuple[ProcessedClip, ...]
    excluded: tuple[ExcludedClip, ...]
