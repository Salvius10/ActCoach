import numpy
import pytest
import soundfile
from tests.preprocess.audio_samples import create_tone, write_audio

from preprocess.audio_converter import convert_to_mono_samples
from preprocess.clip_preprocessor import preprocess_clips
from shared.dataset_catalogue import HINDI_BHARDWAJ
from shared.dataset_models import Emotion, ExclusionReason, SourceClip
from shared.pipeline_errors import DatasetIntegrityError
from preprocess.silence_trimmer import trim_silence


def create_clip(source_file, recording_name, emotion=Emotion.SAD):
    return SourceClip(
        dataset="example", language=HINDI_BHARDWAJ.language, role=HINDI_BHARDWAJ.role, speaker_id="speaker-01",
        gender=None, original_emotion=emotion or "disgust", emotion=emotion, recording_name=recording_name,
        source_file=source_file,
    )


def test_converts_stereo_to_sixteen_kilohertz_mono(tmp_path):
    tone = create_tone(1, sample_rate=48000)
    write_audio(tmp_path / "stereo.wav", numpy.column_stack([tone, tone]), sample_rate=48000)
    write_audio(tmp_path / "mono.wav", create_tone(2))
    stereo, mono = convert_to_mono_samples([tmp_path / "stereo.wav", tmp_path / "mono.wav"])
    assert stereo.ndim == mono.ndim == 1
    assert abs(len(stereo) - 16000) < 50
    assert len(mono) == 32000


def test_reports_unreadable_audio(tmp_path):
    (tmp_path / "broken.wav").write_bytes(b"not audio")
    with pytest.raises(DatasetIntegrityError):
        convert_to_mono_samples([tmp_path / "broken.wav"])


def test_trims_silence_but_keeps_padding():
    speech = (create_tone(1) * 32767).astype(numpy.int16)
    silence = numpy.zeros(16000, dtype=numpy.int16)
    trimmed = trim_silence(numpy.concatenate([silence, speech, silence]))
    assert abs(len(trimmed) - 19200) <= 320


def test_records_kept_and_excluded_clips(tmp_path):
    raw_folder, processed_folder = tmp_path / "raw", tmp_path / "processed"
    write_audio(raw_folder / "first.wav", create_tone(1))
    write_audio(raw_folder / "copy.wav", create_tone(1))
    write_audio(raw_folder / "short.wav", create_tone(0.2))
    write_audio(raw_folder / "disgust.wav", create_tone(1, frequency=300))
    clips = [
        create_clip(raw_folder / "first.wav", "one"),
        create_clip(raw_folder / "copy.wav", "two"),
        create_clip(raw_folder / "short.wav", "three"),
        create_clip(raw_folder / "disgust.wav", "four", emotion=None),
    ]
    result = preprocess_clips(clips, raw_folder, processed_folder, "example")
    kept, = result.processed
    assert kept.processed_file == "example/sad/speaker-01_one.wav"
    assert soundfile.info(processed_folder / kept.processed_file).samplerate == 16000
    assert {clip.source_file: clip.reason for clip in result.excluded} == {
        "copy.wav": ExclusionReason.DUPLICATE_AUDIO,
        "short.wav": ExclusionReason.TOO_SHORT,
        "disgust.wav": ExclusionReason.UNUSED_EMOTION,
    }


def test_refuses_two_recordings_with_the_same_name(tmp_path):
    write_audio(tmp_path / "first.wav", create_tone(1))
    write_audio(tmp_path / "second.wav", create_tone(1, frequency=300))
    clips = [create_clip(tmp_path / "first.wav", "one"), create_clip(tmp_path / "second.wav", "one")]
    with pytest.raises(DatasetIntegrityError):
        preprocess_clips(clips, tmp_path, tmp_path / "processed", "example")
