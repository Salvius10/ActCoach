from features.acoustic_feature_extractor import acoustic_feature_names, extract_acoustic_features
from features.feature_table import write_feature_table
from shared.data_paths import FEATURES_FILE, MANIFEST_FILE, PROCESSED_FOLDER
from shared.dataset_models import DatasetRole
from shared.manifest_reader import read_manifest

clips = read_manifest(MANIFEST_FILE, DatasetRole.TRAINING)
features = extract_acoustic_features(clips, PROCESSED_FOLDER)
write_feature_table(clips, acoustic_feature_names(), features, FEATURES_FILE)
print(f"{features.shape[0]} clips, {features.shape[1]} features each: {FEATURES_FILE}")
