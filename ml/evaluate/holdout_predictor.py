from itertools import chain

import numpy
from joblib import Parallel, delayed
from threadpoolctl import threadpool_limits

from evaluate.evaluation_models import HeldOutPrediction
from shared.worker_count import WORKER_COUNT
from train.emotion_classifier import train_classifier
from train.fit_strength_selector import select_fit_strength
from train.training_data import TrainingData


def predict_held_out_speakers(training_data: TrainingData) -> list[HeldOutPrediction]:
    speaker_predictions = Parallel(n_jobs=WORKER_COUNT)(
        delayed(predict_one_speaker)(training_data, speaker) for speaker in numpy.unique(training_data.speakers)
    )
    return list(chain.from_iterable(speaker_predictions))


def predict_one_speaker(training_data: TrainingData, speaker: str) -> list[HeldOutPrediction]:
    with threadpool_limits(1):
        other_speakers = training_data.select(training_data.speakers != speaker)
        held_out = training_data.select(training_data.speakers == speaker)
        fit_strength = select_fit_strength(other_speakers)
        new_speaker_emotions = train_classifier(other_speakers, fit_strength).predict(held_out.features)
        new_sentence_emotions = predict_unheard_sentences(other_speakers, held_out, fit_strength)
    return [
        HeldOutPrediction(
            clip_id=held_out.clip_ids[index],
            language=held_out.languages[index],
            speaker_id=speaker,
            emotion=held_out.emotions[index],
            predicted_for_new_speaker=new_speaker_emotions[index],
            predicted_for_new_speaker_and_sentence=new_sentence_emotions[index],
            fit_strength=fit_strength,
        )
        for index in range(len(held_out.emotions))
    ]


def predict_unheard_sentences(
    other_speakers: TrainingData, held_out: TrainingData, fit_strength: float
) -> numpy.ndarray:
    predicted_emotions = numpy.empty_like(held_out.emotions)
    for sentence in numpy.unique(held_out.sentences):
        classifier = train_classifier(other_speakers.select(other_speakers.sentences != sentence), fit_strength)
        sentence_clips = held_out.sentences == sentence
        predicted_emotions[sentence_clips] = classifier.predict(held_out.features[sentence_clips])
    return predicted_emotions
