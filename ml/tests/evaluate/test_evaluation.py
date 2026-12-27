import numpy
import pytest

from evaluate import holdout_predictor
from evaluate.holdout_predictor import predict_one_speaker
from evaluate.language_scorer import create_report
from evaluate.speaker_bootstrap import estimate_recall_range
from shared.recall_metrics import average_recall, average_recall_across_languages, recall_by_emotion
from tests.clip_samples import create_separable_data


def test_average_recall_counts_each_emotion_equally():
    true_emotions = numpy.array(["sad", "sad", "sad", "angry"])
    predicted_emotions = numpy.array(["sad", "sad", "sad", "sad"])
    assert recall_by_emotion(true_emotions, predicted_emotions) == {"angry": 0, "sad": 1}
    assert average_recall(true_emotions, predicted_emotions) == 0.5


def test_languages_count_equally():
    emotions = numpy.array(["sad", "sad", "sad", "angry"])
    predictions = numpy.array(["sad", "sad", "sad", "sad"])
    languages = numpy.array(["hi-IN", "hi-IN", "hi-IN", "ta-LK"])
    assert average_recall_across_languages(emotions, predictions, languages) == 0.5


def test_never_trains_on_the_held_out_speaker_or_sentence(monkeypatch):
    training_data = create_separable_data()
    held_out_speaker = training_data.speakers[0]
    held_out_sentences = set(training_data.sentences[training_data.speakers == held_out_speaker])
    selection_speakers = []
    training_sets = []

    def record_selection(other_speakers):
        selection_speakers.extend(other_speakers.speakers)
        return 0.05

    original_train_classifier = holdout_predictor.train_classifier

    def record_training(chosen_data, fit_strength):
        training_sets.append(chosen_data)
        return original_train_classifier(chosen_data, fit_strength)

    monkeypatch.setattr(holdout_predictor, "select_fit_strength", record_selection)
    monkeypatch.setattr(holdout_predictor, "train_classifier", record_training)
    predictions = predict_one_speaker(training_data, held_out_speaker)
    assert held_out_speaker not in selection_speakers
    assert all(held_out_speaker not in training_set.speakers for training_set in training_sets)
    missing_sentences = [held_out_sentences - set(training_set.sentences) for training_set in training_sets]
    assert missing_sentences == [set()] + [{sentence} for sentence in sorted(held_out_sentences)]
    assert all(prediction.predicted_for_new_speaker == prediction.emotion for prediction in predictions)


def test_report_covers_each_language():
    training_data = create_separable_data()
    chosen_speakers = [training_data.speakers[0], training_data.speakers[-1]]
    predictions = [
        prediction for speaker in chosen_speakers for prediction in predict_one_speaker(training_data, speaker)
    ]
    report = create_report(predictions)
    assert [score.language for score in report.languages] == ["hi-IN", "ta-LK"]
    assert all(score.average_recall == pytest.approx(1) and score.clips == 10 for score in report.languages)


def test_range_is_wide_when_speakers_disagree():
    emotions = numpy.array(["sad", "angry"] * 4)
    speakers = numpy.repeat(["first", "second", "third", "fourth"], 2)
    predictions = numpy.where(numpy.isin(speakers, ["first", "second"]), emotions, "happy")
    recall_range = estimate_recall_range(emotions, predictions, speakers)
    assert recall_range.lowest == 0
    assert recall_range.highest == 1
