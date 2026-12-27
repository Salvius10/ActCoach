from features.feature_table import read_feature_table
from shared.data_paths import FEATURES_FILE, MANIFEST_FILE
from shared.dataset_models import DatasetRole
from shared.manifest_reader import read_manifest
from train.training_data import TrainingData, create_training_data


def load_training_data() -> TrainingData:
    clips = read_manifest(MANIFEST_FILE, DatasetRole.TRAINING)
    feature_names, features = read_feature_table(clips, FEATURES_FILE)
    return create_training_data(clips, feature_names, features)
