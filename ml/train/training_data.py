from collections.abc import Sequence
from dataclasses import dataclass
from typing import Self

import numpy

from shared.dataset_models import ProcessedClip

RECORDING_LEVEL_MARKERS = ("loudness", "equivalent", "flux")


@dataclass(frozen=True)
class TrainingData:
    feature_names: list[str]
    features: numpy.ndarray
    clip_ids: numpy.ndarray
    emotions: numpy.ndarray
    languages: numpy.ndarray
    speakers: numpy.ndarray
    sentences: numpy.ndarray

    def select(self, chosen_clips: numpy.ndarray) -> Self:
        return type(self)(
            feature_names=self.feature_names,
            features=self.features[chosen_clips],
            clip_ids=self.clip_ids[chosen_clips],
            emotions=self.emotions[chosen_clips],
            languages=self.languages[chosen_clips],
            speakers=self.speakers[chosen_clips],
            sentences=self.sentences[chosen_clips],
        )


def create_training_data(
    clips: Sequence[ProcessedClip], feature_names: Sequence[str], features: numpy.ndarray
) -> TrainingData:
    kept_columns = [index for index, name in enumerate(feature_names) if not depends_on_recording_level(name)]
    return TrainingData(
        feature_names=[feature_names[index] for index in kept_columns],
        features=features[:, kept_columns],
        clip_ids=numpy.array([clip.clip_id for clip in clips]),
        emotions=numpy.array([clip.emotion.value for clip in clips]),
        languages=numpy.array([clip.language.value for clip in clips]),
        speakers=numpy.array([clip.speaker_id for clip in clips]),
        sentences=numpy.array([read_sentence(clip) for clip in clips]),
    )


def depends_on_recording_level(feature_name: str) -> bool:
    return any(marker in feature_name.lower() for marker in RECORDING_LEVEL_MARKERS)


def read_sentence(clip: ProcessedClip) -> str:
    sentence_number = clip.clip_id.rpartition("sentence-")[2]
    return f"{clip.dataset}_{sentence_number}"
