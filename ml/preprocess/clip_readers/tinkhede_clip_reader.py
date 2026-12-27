from collections.abc import Iterator
from pathlib import Path

from shared.dataset_models import DatasetSource, Emotion, SourceClip
from preprocess.clip_readers.trailing_number import read_trailing_number

EMOTIONS_BY_FOLDER = {
    "Angry": Emotion.ANGRY,
    "Happy": Emotion.HAPPY,
    "Sad": Emotion.SAD,
    "Neutral": Emotion.NEUTRAL,
}
HINDI_FOLDER = "Hindi"


def read_tinkhede_clips(source: DatasetSource, raw_folder: Path) -> Iterator[SourceClip]:
    for audio_file in sorted(raw_folder.glob(f"*/{HINDI_FOLDER}/*/*.wav")):
        emotion_folder = audio_file.parent
        speaker_number = int(audio_file.stem.split("_")[0].removeprefix("S"))
        recording_number = read_trailing_number(audio_file.stem.rstrip(")"))
        yield SourceClip(
            dataset=source.name,
            language=source.language,
            role=source.role,
            speaker_id=f"tinkhede-{speaker_number:02d}",
            gender=None,
            original_emotion=emotion_folder.name,
            emotion=EMOTIONS_BY_FOLDER.get(emotion_folder.name),
            recording_name=f"recording-{recording_number:02d}",
            source_file=audio_file,
        )
