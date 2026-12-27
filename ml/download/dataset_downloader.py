from datetime import UTC, datetime
from pathlib import Path

from download.archive_extractor import extract_audio_files
from shared.data_paths import ARCHIVES_FOLDER, PROVENANCE_FILE_NAME, RAW_FOLDER
from shared.dataset_models import DatasetProvenance, DatasetSource, KaggleLocation
from download.hugging_face_files import fetch_hugging_face_files
from download.kaggle_archive import fetch_kaggle_archive
from shared.pipeline_errors import DatasetIntegrityError


def download_dataset(source: DatasetSource) -> DatasetProvenance:
    raw_folder = RAW_FOLDER / source.name
    provenance_path = raw_folder / PROVENANCE_FILE_NAME
    if provenance_path.exists():
        provenance = DatasetProvenance.model_validate_json(provenance_path.read_text(encoding="utf-8"))
        if provenance.source == source and count_audio_files(raw_folder) == source.expected_audio_files:
            return provenance
    fetch_files(source, raw_folder)
    audio_files = count_audio_files(raw_folder)
    if audio_files != source.expected_audio_files:
        raise DatasetIntegrityError(
            f"{source.name} has {audio_files} audio files, expected {source.expected_audio_files}."
        )
    provenance = DatasetProvenance(source=source, obtained_at=datetime.now(UTC), audio_files=audio_files)
    provenance_path.write_text(provenance.model_dump_json(indent=2), encoding="utf-8")
    return provenance


def fetch_files(source: DatasetSource, raw_folder: Path) -> None:
    raw_folder.mkdir(parents=True, exist_ok=True)
    if isinstance(source.location, KaggleLocation):
        archive_path = ARCHIVES_FOLDER / f"{source.name}.zip"
        fetch_kaggle_archive(source.location, archive_path)
        extract_audio_files(archive_path, raw_folder)
        archive_path.unlink()
    else:
        fetch_hugging_face_files(source.location, raw_folder, source.page_url)


def count_audio_files(folder: Path) -> int:
    return sum(1 for audio_file in folder.rglob("*.wav"))
