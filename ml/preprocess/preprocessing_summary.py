from collections import Counter

from shared.dataset_models import Emotion, PreprocessingResult


def summarise_dataset(dataset_name: str, result: PreprocessingResult) -> str:
    emotion_counts = Counter(clip.emotion for clip in result.processed)
    reason_counts = Counter(clip.reason for clip in result.excluded)
    speaker_count = len({clip.speaker_id for clip in result.processed})
    minutes = sum(clip.processed_seconds for clip in result.processed) / 60
    emotions = ", ".join(f"{emotion} {emotion_counts[emotion]}" for emotion in Emotion)
    reasons = ", ".join(f"{reason} {count}" for reason, count in sorted(reason_counts.items())) or "none"
    return (
        f"{dataset_name}: {len(result.processed)} clips, {speaker_count} speakers, {minutes:.1f} minutes\n"
        f"  kept: {emotions}\n"
        f"  excluded: {reasons}"
    )
