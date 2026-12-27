import zipfile

import pytest

from download.archive_extractor import extract_audio_files
from shared.checksums import file_sha256
from shared.dataset_models import KaggleLocation
from download.kaggle_archive import fetch_kaggle_archive
from shared.pipeline_errors import DatasetIntegrityError


def test_extracts_audio_only(tmp_path):
    with zipfile.ZipFile(tmp_path / "set.zip", "w") as archive:
        archive.writestr("set/clip.wav", "audio")
        archive.writestr("set/speaker names.xlsx", "private")
    extract_audio_files(tmp_path / "set.zip", tmp_path / "raw")
    assert [path.name for path in (tmp_path / "raw").rglob("*") if path.is_file()] == ["clip.wav"]


def test_refuses_paths_outside_the_folder(tmp_path):
    with zipfile.ZipFile(tmp_path / "set.zip", "w") as archive:
        archive.writestr("../clip.wav", "audio")
    with pytest.raises(DatasetIntegrityError):
        extract_audio_files(tmp_path / "set.zip", tmp_path / "raw")


def test_complete_archive_is_checked_without_downloading(tmp_path):
    archive_path = tmp_path / "set.zip"
    archive_path.write_bytes(b"content")
    location = KaggleLocation(
        repository="nobody/nothing", version=1, archive_sha256=file_sha256(archive_path), archive_bytes=7
    )
    fetch_kaggle_archive(location, archive_path)
    with pytest.raises(DatasetIntegrityError):
        fetch_kaggle_archive(location.model_copy(update={"archive_sha256": "wrong"}), archive_path)
