from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from train.training_data import TrainingData

MAXIMUM_ITERATIONS = 5000


def train_classifier(training_data: TrainingData, fit_strength: float) -> Pipeline:
    classifier = Pipeline(
        [
            ("scaler", StandardScaler()),
            (
                "regression",
                LogisticRegression(C=fit_strength, class_weight="balanced", max_iter=MAXIMUM_ITERATIONS),
            ),
        ]
    )
    return classifier.fit(training_data.features, training_data.emotions)
