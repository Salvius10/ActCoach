import sys

from preprocess.clip_preprocessor import preprocess_clips
from preprocess.clip_readers.clip_reader_registry import CLIP_READERS
from shared.data_paths import PROCESSED_FOLDER, PROVENANCE_FILE_NAME, RAW_FOLDER
from shared.dataset_catalogue import DATASETS
from shared.dataset_models import ExcludedClip, ProcessedClip
from preprocess.preprocessing_summary import summarise_dataset
from preprocess.table_writer import write_table

processed_clips = []
excluded_clips = []
for name, source in DATASETS.items():
    dataset_folder = RAW_FOLDER / name
    if not (dataset_folder / PROVENANCE_FILE_NAME).exists():
        print(f"{name}: skipped, not downloaded", file=sys.stderr)
        continue
    result = preprocess_clips(CLIP_READERS[name](source, dataset_folder), RAW_FOLDER, PROCESSED_FOLDER, name)
    processed_clips.extend(result.processed)
    excluded_clips.extend(result.excluded)
    print(summarise_dataset(name, result))

write_table(processed_clips, ProcessedClip, PROCESSED_FOLDER / "manifest.csv")
write_table(excluded_clips, ExcludedClip, PROCESSED_FOLDER / "excluded.csv")
print(f"Manifest: {PROCESSED_FOLDER / 'manifest.csv'}")
