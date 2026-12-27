import numpy


def recall_by_emotion(true_emotions: numpy.ndarray, predicted_emotions: numpy.ndarray) -> dict[str, float]:
    return {
        str(emotion): float(numpy.mean(predicted_emotions[true_emotions == emotion] == emotion))
        for emotion in numpy.unique(true_emotions)
    }


def average_recall(true_emotions: numpy.ndarray, predicted_emotions: numpy.ndarray) -> float:
    return float(numpy.mean(list(recall_by_emotion(true_emotions, predicted_emotions).values())))


def average_recall_across_languages(
    true_emotions: numpy.ndarray, predicted_emotions: numpy.ndarray, languages: numpy.ndarray
) -> float:
    return float(
        numpy.mean(
            [
                average_recall(true_emotions[languages == language], predicted_emotions[languages == language])
                for language in numpy.unique(languages)
            ]
        )
    )
