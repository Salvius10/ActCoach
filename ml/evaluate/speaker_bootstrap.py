import numpy

from evaluate.evaluation_models import RecallRange
from shared.recall_metrics import average_recall

RESAMPLE_COUNT = 2000
RANGE_PERCENTILES = (2.5, 97.5)
RANDOM_SEED = 20261227


def estimate_recall_range(
    true_emotions: numpy.ndarray, predicted_emotions: numpy.ndarray, speakers: numpy.ndarray
) -> RecallRange:
    generator = numpy.random.default_rng(RANDOM_SEED)
    clips_by_speaker = [numpy.flatnonzero(speakers == speaker) for speaker in numpy.unique(speakers)]
    recalls = []
    for resample_index in range(RESAMPLE_COUNT):
        chosen_speakers = generator.integers(len(clips_by_speaker), size=len(clips_by_speaker))
        chosen_clips = numpy.concatenate([clips_by_speaker[index] for index in chosen_speakers])
        recalls.append(average_recall(true_emotions[chosen_clips], predicted_emotions[chosen_clips]))
    lowest, highest = numpy.percentile(recalls, RANGE_PERCENTILES)
    return RecallRange(lowest=lowest, highest=highest)
