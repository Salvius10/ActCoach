from shared.dataset_models import Emotion, FrozenModel, Language


class HeldOutPrediction(FrozenModel):
    clip_id: str
    language: Language
    speaker_id: str
    emotion: Emotion
    predicted_for_new_speaker: Emotion
    predicted_for_new_speaker_and_sentence: Emotion
    fit_strength: float


class RecallRange(FrozenModel):
    lowest: float
    highest: float


class LanguageScore(FrozenModel):
    language: Language
    speakers: int
    clips: int
    average_recall: float
    likely_range: RecallRange
    accuracy: float
    recall_by_emotion: dict[Emotion, float]
    average_recall_for_new_sentences: float
    accuracy_by_speaker: dict[str, float]
    confusion: dict[Emotion, dict[Emotion, int]]


class EvaluationReport(FrozenModel):
    chance_average_recall: float
    fit_strength_counts: dict[str, int]
    languages: tuple[LanguageScore, ...]
