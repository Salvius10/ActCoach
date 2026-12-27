from pathlib import Path

import requests

from shared.checksums import file_sha256
from shared.dataset_models import KaggleLocation
from shared.pipeline_errors import DatasetIntegrityError

DOWNLOAD_ADDRESS = "https://www.kaggle.com/api/v1/datasets/download"
CHUNK_BYTES = 1024 * 1024
TIMEOUT_SECONDS = 60


def fetch_kaggle_archive(location: KaggleLocation, archive_path: Path) -> None:
    received_bytes = archive_path.stat().st_size if archive_path.exists() else 0
    if received_bytes < location.archive_bytes:
        download_remaining_bytes(location, archive_path, received_bytes)
    if file_sha256(archive_path) != location.archive_sha256:
        raise DatasetIntegrityError(
            f"{archive_path} does not match the expected checksum. Delete it and download again."
        )


def download_remaining_bytes(location: KaggleLocation, archive_path: Path, received_bytes: int) -> None:
    archive_path.parent.mkdir(parents=True, exist_ok=True)
    with requests.get(
        f"{DOWNLOAD_ADDRESS}/{location.repository}",
        params={"datasetVersionNumber": location.version},
        headers={"Range": f"bytes={received_bytes}-"} if received_bytes else {},
        stream=True,
        timeout=TIMEOUT_SECONDS,
    ) as response:
        response.raise_for_status()
        resumed = response.status_code == requests.codes.partial_content
        with archive_path.open("ab" if resumed else "wb") as archive_file:
            for chunk in response.iter_content(CHUNK_BYTES):
                archive_file.write(chunk)
