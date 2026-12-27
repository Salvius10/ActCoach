import pytest

from preprocess.clip_readers.bhardwaj_clip_reader import read_bhardwaj_clips
from shared.dataset_catalogue import HINDI_BHARDWAJ, HINDI_TINKHEDE, TAMIL_EMOTA
from shared.dataset_models import Emotion, Gender
from preprocess.clip_readers.emota_clip_reader import read_emota_clips
from preprocess.clip_readers.tinkhede_clip_reader import read_tinkhede_clips
from preprocess.clip_readers.trailing_number import read_trailing_number


def create_file(file_path, content=""):
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_text(content, encoding="utf-8")


def test_bhardwaj_uses_folder_for_emotion_and_filename_for_session(tmp_path):
    create_file(tmp_path / "my Dataset/4/session4/happy/4.5.happy-08.wav")
    create_file(tmp_path / "my Dataset/4/session3/disgust/4.3.disgust 07.wav")
    create_file(tmp_path / "my Dataset/7/session5/sad/7.5.Sad-05.wav")
    disgust, happy, sad = read_bhardwaj_clips(HINDI_BHARDWAJ, tmp_path)
    assert disgust.emotion is None
    assert (happy.speaker_id, happy.recording_name) == ("bhardwaj-04", "session-5_sentence-08")
    assert (happy.emotion, happy.gender) == (Emotion.HAPPY, Gender.FEMALE)
    assert (sad.emotion, sad.gender) == (Emotion.SAD, Gender.MALE)


def test_tinkhede_reads_only_hindi(tmp_path):
    create_file(tmp_path / "Set/Hindi/Angry/S6_HS_Anger_ (12).wav")
    create_file(tmp_path / "Set/Hindi/Happy/S29_HS_Happy_1.wav")
    create_file(tmp_path / "Set/Marathi/Angry/S1_MS_Angry_ (1).wav")
    angry, happy = read_tinkhede_clips(HINDI_TINKHEDE, tmp_path)
    assert (angry.speaker_id, angry.recording_name, angry.emotion) == ("tinkhede-06", "recording-12", Emotion.ANGRY)
    assert (happy.speaker_id, happy.recording_name) == ("tinkhede-29", "recording-01")


def test_emota_joins_speaker_details(tmp_path):
    create_file(tmp_path / "meta/speaker_details.csv", "actor_id,age,gender,region\n11,25,male,western\n")
    create_file(tmp_path / "data/11_18_fea.wav")
    clip, = read_emota_clips(TAMIL_EMOTA, tmp_path)
    assert (clip.speaker_id, clip.recording_name) == ("emota-11", "sentence-18")
    assert (clip.emotion, clip.gender) == (Emotion.FEAR, Gender.MALE)


def test_trailing_number_is_required():
    assert read_trailing_number("anger-07") == 7
    with pytest.raises(ValueError):
        read_trailing_number("anger")
