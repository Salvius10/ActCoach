import argparse
import sys

from shared.dataset_catalogue import DATASETS
from download.dataset_downloader import download_dataset
from shared.pipeline_errors import DatasetAccessError

parser = argparse.ArgumentParser()
parser.add_argument("datasets", nargs="*", metavar="dataset", help=f"any of: {', '.join(DATASETS)} (default: all)")
requested_names = parser.parse_args().datasets or list(DATASETS)
unknown_names = [name for name in requested_names if name not in DATASETS]
if unknown_names:
    parser.error(f"unknown datasets: {', '.join(unknown_names)}")

unavailable_count = 0
for name in requested_names:
    try:
        provenance = download_dataset(DATASETS[name])
        print(f"{name}: {provenance.audio_files} audio files ready")
    except DatasetAccessError as error:
        unavailable_count += 1
        print(f"{name}: {error}", file=sys.stderr)
sys.exit(1 if unavailable_count else 0)
