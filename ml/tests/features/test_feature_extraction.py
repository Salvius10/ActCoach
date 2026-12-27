import numpy
import pytest
import soundfile

from features.acoustic_feature_extractor import acoustic_feature_names, extract_clip
from features.feature_table import read_feature_table, write_feature_table
from shared.checksums import bytes_sha256
from shared.pipeline_errors import DatasetIntegrityError
from tests.clip_samples import create_processed_clip


def write_noise(audio_path):
    samples = numpy.random.default_rng(1).integers(-8000, 8000, 16000).astype(numpy.int16)
    soundfile.write(audio_path, samples, 16000, subtype="PCM_16")
    return bytes_sha256(samples.tobytes())


def test_extracts_one_finite_value_per_feature(tmp_path):
    audio_sha256 = write_noise(tmp_path / "clip.wav")
    clip = create_processed_clip(processed_file="clip.wav", processed_audio_sha256=audio_sha256)
    features = extract_clip(clip, tmp_path)
    assert features.shape == (len(acoustic_feature_names()),) == (88,)
    assert numpy.isfinite(features).all()


def test_refuses_audio_that_differs_from_the_manifest(tmp_path):
    write_noise(tmp_path / "clip.wav")
    with pytest.raises(DatasetIntegrityError):
        extract_clip(create_processed_clip(processed_file="clip.wav", processed_audio_sha256="other"), tmp_path)


def test_feature_table_keeps_exact_values_and_detects_old_tables(tmp_path):
    clips = [create_processed_clip(clip_id="first"), create_processed_clip(clip_id="second")]
    features = numpy.array([[0.1, 1 / 3], [-2.5, 1e-9]])
    write_feature_table(clips, ["pitch", "jitter"], features, tmp_path / "features.csv")
    names, loaded_features = read_feature_table(clips, tmp_path / "features.csv")
    assert names == ["pitch", "jitter"]
    assert numpy.array_equal(loaded_features, features)
    with pytest.raises(DatasetIntegrityError):
        read_feature_table(clips[::-1], tmp_path / "features.csv")
