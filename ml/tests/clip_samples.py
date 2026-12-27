import numpy

from shared.dataset_models import DatasetRole, Emotion, Language, ProcessedClip
from train.training_data import create_training_data

FEATURE_NAMES = ["pitch", "Loudness_mean", "jitter", "shimmer", "slope", "rate"]


def create_processed_clip(**changes):
    details = dict(
        clip_id="speaker-01_sad_sentence-01", dataset="example", language=Language.HINDI, role=DatasetRole.TRAINING,
        speaker_id="speaker-01", gender=None, emotion=Emotion.SAD, processed_file="clip.wav",
        processed_audio_sha256="checksum", processed_seconds=1, source_file="clip.wav", source_file_sha256="checksum",
        source_sample_rate=16000, source_channels=1, source_seconds=1,
    )
    return ProcessedClip(**{**details, **changes})


def create_separable_data(speakers_per_language=6, sentence_count=2):
    generator = numpy.random.default_rng(1)
    clips = []
    features = []
    for language in Language:
        for speaker_number in range(speakers_per_language):
            speaker = f"{language}-{speaker_number}"
            for emotion_number, emotion in enumerate(Emotion):
                for sentence in range(sentence_count):
                    clip_id = f"{speaker}_{emotion}_sentence-{sentence:02}"
                    clips.append(
                        create_processed_clip(
                            clip_id=clip_id, dataset=language, language=language, speaker_id=speaker, emotion=emotion
                        )
                    )
                    clip_features = generator.normal(0, 0.1, len(FEATURE_NAMES))
                    clip_features[emotion_number + (emotion_number > 0)] += 5
                    features.append(clip_features)
    return create_training_data(clips, FEATURE_NAMES, numpy.array(features))
