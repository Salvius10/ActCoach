from evaluate.evaluation_models import EvaluationReport, LanguageScore
from shared.dataset_models import Emotion


def format_report(report: EvaluationReport) -> str:
    sections = [format_language(score) for score in report.languages]
    strengths = ", ".join(f"{strength} for {count}" for strength, count in report.fit_strength_counts.items())
    return "\n\n".join([*sections, f"Chance: {report.chance_average_recall:.1%}. Fit strength: {strengths} speakers"])


def format_language(score: LanguageScore) -> str:
    recalls = ", ".join(f"{emotion} {recall:.1%}" for emotion, recall in score.recall_by_emotion.items())
    speaker_accuracies = score.accuracy_by_speaker.values()
    lines = [
        f"{score.language}: {score.clips} clips, {score.speakers} speakers",
        f"  average recall: {score.average_recall:.1%}"
        f" (95% range {score.likely_range.lowest:.1%} to {score.likely_range.highest:.1%})",
        f"  average recall when the sentence is also new: {score.average_recall_for_new_sentences:.1%}",
        f"  accuracy: {score.accuracy:.1%}, by speaker {min(speaker_accuracies):.1%} to {max(speaker_accuracies):.1%}",
        f"  recall: {recalls}",
        "  actual \\ predicted " + "".join(f"{emotion:>9}" for emotion in Emotion),
    ]
    for actual in Emotion:
        lines.append(f"  {actual:<19}" + "".join(f"{score.confusion[actual][guess]:>9}" for guess in Emotion))
    return "\n".join(lines)
