import os
import shutil
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from itertools import batched, chain
from pathlib import Path

import numpy
import soundfile

from preprocess.audio_converter import SAMPLE_RATE, convert_to_mono_samples
from shared.checksums import bytes_sha256, file_sha256
from shared.dataset_models import (
    ExcludedClip,
    ExclusionReason,
    PreprocessingResult,
    ProcessedClip,
    SourceClip,
)
from shared.pipeline_errors import DatasetIntegrityError
from preprocess.silence_trimmer import trim_silence

MINIMUM_SPEECH_SECONDS = 0.5
CLIPS_PER_BATCH = 40
WORKER_COUNT = max(1, (os.cpu_count() or 2) // 2)


def preprocess_clips(
    clips: Iterable[SourceClip], raw_folder: Path, processed_folder: Path, dataset_name: str
) -> PreprocessingResult:
    dataset_folder = processed_folder / dataset_name
    if dataset_folder.exists():
        shutil.rmtree(dataset_folder)
    processed: dict[str, ProcessedClip] = {}
    clip_ids: set[str] = set()
    excluded: list[ExcludedClip] = []
    usable_clips: list[SourceClip] = []
    for clip in clips:
        if clip.emotion is None:
            detail = f"{clip.original_emotion} is not one of the app's emotions"
            excluded.append(exclude_clip(clip, raw_folder, ExclusionReason.UNUSED_EMOTION, detail))
        else:
            usable_clips.append(clip)
    with ThreadPoolExecutor(WORKER_COUNT) as executor:
        prepared_batches = executor.map(prepare_samples, batched(usable_clips, CLIPS_PER_BATCH))
        prepared_samples = chain.from_iterable(prepared_batches)
        for clip, samples in zip(usable_clips, prepared_samples, strict=True):
            if len(samples) < MINIMUM_SPEECH_SECONDS * SAMPLE_RATE:
                detail = f"{len(samples) / SAMPLE_RATE:.2f} seconds of speech"
                excluded.append(exclude_clip(clip, raw_folder, ExclusionReason.TOO_SHORT, detail))
                continue
            audio_sha256 = bytes_sha256(samples.tobytes())
            if audio_sha256 in processed:
                detail = f"same audio as {processed[audio_sha256].source_file}"
                excluded.append(exclude_clip(clip, raw_folder, ExclusionReason.DUPLICATE_AUDIO, detail))
                continue
            processed_clip = save_clip(clip, samples, audio_sha256, raw_folder, processed_folder)
            if processed_clip.clip_id in clip_ids:
                raise DatasetIntegrityError(f"Two recordings share the name {processed_clip.clip_id}")
            clip_ids.add(processed_clip.clip_id)
            processed[audio_sha256] = processed_clip
    return PreprocessingResult(processed=tuple(processed.values()), excluded=tuple(excluded))


def prepare_samples(clips: Sequence[SourceClip]) -> list[numpy.ndarray]:
    converted_clips = convert_to_mono_samples([clip.source_file for clip in clips])
    return [trim_when_long_enough(samples) for samples in converted_clips]


def trim_when_long_enough(samples: numpy.ndarray) -> numpy.ndarray:
    if len(samples) < MINIMUM_SPEECH_SECONDS * SAMPLE_RATE:
        return samples
    return trim_silence(samples)


def save_clip(
    clip: SourceClip, samples: numpy.ndarray, audio_sha256: str, raw_folder: Path, processed_folder: Path
) -> ProcessedClip:
    clip_id = f"{clip.speaker_id}_{clip.emotion}_{clip.recording_name}"
    processed_path = processed_folder / clip.dataset / clip.emotion / f"{clip.speaker_id}_{clip.recording_name}.wav"
    processed_path.parent.mkdir(parents=True, exist_ok=True)
    soundfile.write(processed_path, samples, SAMPLE_RATE, subtype="PCM_16")
    source_details = soundfile.info(clip.source_file)
    return ProcessedClip(
        clip_id=clip_id,
        dataset=clip.dataset,
        language=clip.language,
        role=clip.role,
        speaker_id=clip.speaker_id,
        gender=clip.gender,
        emotion=clip.emotion,
        processed_file=processed_path.relative_to(processed_folder).as_posix(),
        processed_audio_sha256=audio_sha256,
        processed_seconds=round(len(samples) / SAMPLE_RATE, 3),
        source_file=clip.source_file.relative_to(raw_folder).as_posix(),
        source_file_sha256=file_sha256(clip.source_file),
        source_sample_rate=source_details.samplerate,
        source_channels=source_details.channels,
        source_seconds=round(source_details.duration, 3),
    )


def exclude_clip(clip: SourceClip, raw_folder: Path, reason: ExclusionReason, detail: str) -> ExcludedClip:
    return ExcludedClip(
        dataset=clip.dataset,
        speaker_id=clip.speaker_id,
        original_emotion=clip.original_emotion,
        source_file=clip.source_file.relative_to(raw_folder).as_posix(),
        reason=reason,
        detail=detail,
    )
