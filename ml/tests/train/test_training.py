import json

import numpy

from tests.clip_samples import create_processed_clip, create_separable_data
from train.emotion_classifier import train_classifier
from train.fit_strength_selector import FIT_STRENGTHS, select_fit_strength
from train.model_exporter import export_model
from train.training_data import create_training_data


def test_drops_recording_level_features_and_reads_sentence():
    clip = create_processed_clip(clip_id="speaker-01_sad_session-2_sentence-07")
    names = ["pitch", "loudness_mean", "equivalentSoundLevel_dBp", "spectralFlux_mean", "jitter"]
    training_data = create_training_data([clip], names, numpy.arange(5.0).reshape(1, 5))
    assert training_data.feature_names == ["pitch", "jitter"]
    assert training_data.features.tolist() == [[0, 4]]
    assert training_data.sentences.tolist() == ["example_07"]


def test_selects_one_of_the_allowed_fit_strengths():
    assert select_fit_strength(create_separable_data()) in FIT_STRENGTHS


def test_exported_numbers_give_the_same_probabilities(tmp_path):
    training_data = create_separable_data()
    classifier = train_classifier(training_data, 0.05)
    export_model(classifier, training_data.feature_names, tmp_path / "emotion.json")
    model = json.loads((tmp_path / "emotion.json").read_text(encoding="utf-8"))
    scaled_features = (training_data.features - model["mean"]) / model["scale"]
    scores = scaled_features @ numpy.array(model["coef"]).T + model["intercept"]
    exponentials = numpy.exp(scores - scores.max(axis=1, keepdims=True))
    probabilities = exponentials / exponentials.sum(axis=1, keepdims=True)
    assert model["classes"] == ["angry", "fear", "happy", "neutral", "sad"]
    assert numpy.allclose(probabilities, classifier.predict_proba(training_data.features))
