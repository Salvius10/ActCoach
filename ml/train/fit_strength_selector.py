import numpy
from sklearn.model_selection import StratifiedGroupKFold

from shared.recall_metrics import average_recall_across_languages
from train.emotion_classifier import train_classifier
from train.training_data import TrainingData

FIT_STRENGTHS = (0.001, 0.005, 0.05, 0.5, 5.0)
SPEAKER_GROUPS = 5
RANDOM_SEED = 20261227


def select_fit_strength(training_data: TrainingData) -> float:
    scores = {strength: score_fit_strength(training_data, strength) for strength in FIT_STRENGTHS}
    return max(scores, key=scores.get)


def score_fit_strength(training_data: TrainingData, fit_strength: float) -> float:
    splitter = StratifiedGroupKFold(SPEAKER_GROUPS, shuffle=True, random_state=RANDOM_SEED)
    predicted_emotions = numpy.empty_like(training_data.emotions)
    folds = splitter.split(training_data.features, training_data.languages, training_data.speakers)
    for training_clips, validation_clips in folds:
        classifier = train_classifier(training_data.select(training_clips), fit_strength)
        predicted_emotions[validation_clips] = classifier.predict(training_data.features[validation_clips])
    return average_recall_across_languages(
        training_data.emotions, predicted_emotions, training_data.languages
    )
