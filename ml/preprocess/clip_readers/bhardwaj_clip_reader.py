from collections.abc import Iterator
from pathlib import Path

from shared.dataset_models import DatasetSource, Emotion, Gender, SourceClip
from preprocess.clip_readers.trailing_number import read_trailing_number

EMOTIONS_BY_FOLDER = {
    "anger": Emotion.ANGRY,
    "happy": Emotion.HAPPY,
    "sad": Emotion.SAD,
    "fear": Emotion.FEAR,
    "neutral": Emotion.NEUTRAL,
}
FEMALE_SPEAKERS = {1, 2, 3, 4}


def read_bhardwaj_clips(source: DatasetSource, raw_folder: Path) -> Iterator[SourceClip]:
    for audio_file in sorted(raw_folder.rglob("*.wav")):
        emotion_folder = audio_file.parent
        speaker_number = int(emotion_folder.parent.parent.name)
        session_number = int(audio_file.stem.split(".")[1])
        sentence_number = read_trailing_number(audio_file.stem)
        yield SourceClip(
            dataset=source.name,
            language=source.language,
            role=source.role,
            speaker_id=f"bhardwaj-{speaker_number:02d}",
            gender=Gender.FEMALE if speaker_number in FEMALE_SPEAKERS else Gender.MALE,
            original_emotion=emotion_folder.name,
            emotion=EMOTIONS_BY_FOLDER.get(emotion_folder.name),
            recording_name=f"session-{session_number}_sentence-{sentence_number:02d}",
            source_file=audio_file,
        )
