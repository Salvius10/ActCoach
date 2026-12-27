import csv
from collections.abc import Sequence
from pathlib import Path

import numpy

from shared.dataset_models import ProcessedClip
from shared.pipeline_errors import DatasetIntegrityError

IDENTITY_COLUMNS = ["clip_id", "processed_audio_sha256"]


def write_feature_table(
    clips: Sequence[ProcessedClip], feature_names: Sequence[str], features: numpy.ndarray, table_path: Path
) -> None:
    table_path.parent.mkdir(parents=True, exist_ok=True)
    with table_path.open("w", encoding="utf-8", newline="") as table_file:
        writer = csv.writer(table_file)
        writer.writerow([*IDENTITY_COLUMNS, *feature_names])
        for clip, clip_features in zip(clips, features, strict=True):
            writer.writerow([clip.clip_id, clip.processed_audio_sha256, *clip_features.tolist()])


def read_feature_table(clips: Sequence[ProcessedClip], table_path: Path) -> tuple[list[str], numpy.ndarray]:
    with table_path.open(encoding="utf-8", newline="") as table_file:
        header, *rows = csv.reader(table_file)
    identity_length = len(IDENTITY_COLUMNS)
    expected_identities = [[clip.clip_id, clip.processed_audio_sha256] for clip in clips]
    if [row[:identity_length] for row in rows] != expected_identities:
        raise DatasetIntegrityError(f"{table_path} does not match the manifest, run feature extraction again")
    return header[identity_length:], numpy.array([row[identity_length:] for row in rows], dtype=float)
