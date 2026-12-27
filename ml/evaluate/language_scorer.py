from collections import Counter
from collections.abc import Sequence

import numpy

from evaluate.evaluation_models import EvaluationReport, HeldOutPrediction, LanguageScore
from evaluate.speaker_bootstrap import estimate_recall_range
from shared.dataset_models import Emotion, Language
from shared.recall_metrics import average_recall, recall_by_emotion


def create_report(predictions: Sequence[HeldOutPrediction]) -> EvaluationReport:
    strength_by_speaker = {prediction.speaker_id: prediction.fit_strength for prediction in predictions}
    present_languages = {prediction.language for prediction in predictions}
    return EvaluationReport(
        chance_average_recall=1 / len(Emotion),
        fit_strength_counts=Counter(str(strength) for strength in strength_by_speaker.values()),
        languages=tuple(score_language(predictions, language) for language in sorted(present_languages)),
    )


def score_language(predictions: Sequence[HeldOutPrediction], language: Language) -> LanguageScore:
    chosen = [prediction for prediction in predictions if prediction.language == language]
    emotions = numpy.array([prediction.emotion.value for prediction in chosen])
    predicted = numpy.array([prediction.predicted_for_new_speaker.value for prediction in chosen])
    predicted_new_sentence = numpy.array(
        [prediction.predicted_for_new_speaker_and_sentence.value for prediction in chosen]
    )
    speakers = numpy.array([prediction.speaker_id for prediction in chosen])
    correct = emotions == predicted
    pair_counts = Counter(zip(emotions.tolist(), predicted.tolist(), strict=True))
    return LanguageScore(
        language=language,
        speakers=len(numpy.unique(speakers)),
        clips=len(chosen),
        average_recall=average_recall(emotions, predicted),
        likely_range=estimate_recall_range(emotions, predicted, speakers),
        accuracy=float(numpy.mean(correct)),
        recall_by_emotion=recall_by_emotion(emotions, predicted),
        average_recall_for_new_sentences=average_recall(emotions, predicted_new_sentence),
        accuracy_by_speaker={
            str(speaker): float(numpy.mean(correct[speakers == speaker])) for speaker in numpy.unique(speakers)
        },
        confusion={
            actual: {guess: pair_counts[actual.value, guess.value] for guess in Emotion} for actual in Emotion
        },
    )
