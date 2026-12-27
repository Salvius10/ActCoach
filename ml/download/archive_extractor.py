import zipfile
from pathlib import Path

from shared.pipeline_errors import DatasetIntegrityError


def extract_audio_files(archive_path: Path, target_folder: Path) -> None:
    resolved_target = target_folder.resolve()
    with zipfile.ZipFile(archive_path) as archive:
        for member in archive.infolist():
            if not member.filename.lower().endswith(".wav"):
                continue
            if not (resolved_target / member.filename).resolve().is_relative_to(resolved_target):
                raise DatasetIntegrityError(f"{archive_path} contains an unsafe path: {member.filename}")
            archive.extract(member, resolved_target)
