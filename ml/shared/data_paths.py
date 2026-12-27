from pathlib import Path

MACHINE_LEARNING_FOLDER = Path(__file__).resolve().parent.parent
DATA_FOLDER = MACHINE_LEARNING_FOLDER / "data"
ARCHIVES_FOLDER = DATA_FOLDER / "archives"
RAW_FOLDER = DATA_FOLDER / "raw"
PROCESSED_FOLDER = DATA_FOLDER / "processed"
MANIFEST_FILE = PROCESSED_FOLDER / "manifest.csv"
FEATURES_FILE = DATA_FOLDER / "features" / "acoustic_features.csv"
MODEL_FILE = DATA_FOLDER / "model" / "emotion.json"
EVALUATION_FOLDER = DATA_FOLDER / "evaluation"
PROVENANCE_FILE_NAME = "provenance.json"
