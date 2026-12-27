from pathlib import Path

from huggingface_hub import snapshot_download
from huggingface_hub.errors import GatedRepoError

from shared.dataset_models import HuggingFaceLocation
from shared.pipeline_errors import DatasetAccessError

PARALLEL_DOWNLOADS = 16


def fetch_hugging_face_files(location: HuggingFaceLocation, target_folder: Path, page_url: str) -> None:
    try:
        snapshot_download(
            repo_id=location.repository,
            repo_type="dataset",
            revision=location.revision,
            allow_patterns=list(location.file_patterns),
            local_dir=target_folder,
            max_workers=PARALLEL_DOWNLOADS,
        )
    except GatedRepoError as error:
        raise DatasetAccessError(
            f"Access not granted. Accept the terms at {page_url}, then run: hf auth login"
        ) from error
