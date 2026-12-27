from shared.data_paths import MODEL_FILE
from train.emotion_classifier import train_classifier
from train.fit_strength_selector import select_fit_strength
from train.model_exporter import export_model
from train.training_data_loader import load_training_data

training_data = load_training_data()
fit_strength = select_fit_strength(training_data)
export_model(train_classifier(training_data, fit_strength), training_data.feature_names, MODEL_FILE)
print(f"Trained on {len(training_data.emotions)} clips with fit strength {fit_strength}: {MODEL_FILE}")
