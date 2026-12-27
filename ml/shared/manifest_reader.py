import csv
from pathlib import Path

from shared.dataset_models import DatasetRole, ProcessedClip


def read_manifest(manifest_file: Path, role: DatasetRole) -> list[ProcessedClip]:
    with manifest_file.open(encoding="utf-8", newline="") as opened_file:
        rows = [{**row, "gender": row["gender"] or None} for row in csv.DictReader(opened_file)]
    return [clip for clip in map(ProcessedClip.model_validate, rows) if clip.role == role]
