from pathlib import Path

MACHINE_LEARNING_FOLDER = Path(__file__).resolve().parent.parent
DATA_FOLDER = MACHINE_LEARNING_FOLDER / "data"
ARCHIVES_FOLDER = DATA_FOLDER / "archives"
RAW_FOLDER = DATA_FOLDER / "raw"
PROCESSED_FOLDER = DATA_FOLDER / "processed"
PROVENANCE_FILE_NAME = "provenance.json"
