import csv
from collections.abc import Iterator
from pathlib import Path

from shared.dataset_models import DatasetSource, Emotion, Gender, SourceClip

EMOTIONS_BY_CODE = {
    "ang": Emotion.ANGRY,
    "hap": Emotion.HAPPY,
    "sad": Emotion.SAD,
    "fea": Emotion.FEAR,
    "neu": Emotion.NEUTRAL,
}


def read_emota_clips(source: DatasetSource, raw_folder: Path) -> Iterator[SourceClip]:
    genders = read_speaker_genders(raw_folder / "meta" / "speaker_details.csv")
    for audio_file in sorted((raw_folder / "data").glob("*.wav")):
        speaker_code, sentence_code, emotion_code = audio_file.stem.split("_")
        speaker_number = int(speaker_code)
        yield SourceClip(
            dataset=source.name,
            language=source.language,
            role=source.role,
            speaker_id=f"emota-{speaker_number:02d}",
            gender=genders[speaker_number],
            original_emotion=emotion_code,
            emotion=EMOTIONS_BY_CODE.get(emotion_code),
            recording_name=f"sentence-{int(sentence_code):02d}",
            source_file=audio_file,
        )


def read_speaker_genders(speaker_details_path: Path) -> dict[int, Gender]:
    with speaker_details_path.open(encoding="utf-8-sig", newline="") as speaker_details_file:
        return {int(row["actor_id"]): Gender(row["gender"]) for row in csv.DictReader(speaker_details_file)}
