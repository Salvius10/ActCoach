from shared.dataset_models import (
    DatasetRole,
    DatasetSource,
    HuggingFaceLocation,
    KaggleLocation,
    Language,
)

HINDI_BHARDWAJ = DatasetSource(
    name="hindi_bhardwaj",
    title="Speech Emotion Recognition Hindi, Vishal Bhardwaj",
    language=Language.HINDI,
    role=DatasetRole.TRAINING,
    page_url="https://www.kaggle.com/datasets/vishlb/speech-emotion-recognition-hindi",
    licence="Database: Open Database Licence. Contents: copyright original authors, reuse terms not stated.",
    location=KaggleLocation(
        repository="vishlb/speech-emotion-recognition-hindi",
        version=1,
        archive_sha256="8c790c17ddd7275ddbaf0613c3ae295b87725eb12fedc8273264833798e2d346",
        archive_bytes=314911858,
    ),
    expected_audio_files=3200,
)

HINDI_TINKHEDE = DatasetSource(
    name="hindi_tinkhede",
    title="Indian Speech Emotion Recognition Dataset, Swastika Tinkhede",
    language=Language.HINDI,
    role=DatasetRole.EXTERNAL_TEST,
    page_url="https://www.kaggle.com/datasets/swastikatinkhede/multilingual-speech-dataset",
    licence="CC BY 4.0",
    location=KaggleLocation(
        repository="swastikatinkhede/multilingual-speech-dataset",
        version=8,
        archive_sha256="a41d493d59343226e531ea33449228664580f9b0f882f3eede511c4ebd09e27a",
        archive_bytes=235358918,
    ),
    expected_audio_files=1000,
)

TAMIL_EMOTA = DatasetSource(
    name="tamil_emota",
    title="EmoTa: A Tamil Emotional Speech Dataset",
    language=Language.TAMIL,
    role=DatasetRole.TRAINING,
    page_url="https://huggingface.co/datasets/aaivu-labs/EmoTa",
    licence="EmoTa Academic-Commercial License 1.0: non-commercial academic use only, no redistribution.",
    location=HuggingFaceLocation(
        repository="aaivu-labs/EmoTa",
        revision="58682568acd31be03acf07bb33de3f2528e74563",
        file_patterns=("data/*.wav", "data/metadata.csv", "meta/speaker_details.csv", "LICENSE.txt"),
    ),
    expected_audio_files=936,
)

DATASETS = {source.name: source for source in (HINDI_BHARDWAJ, HINDI_TINKHEDE, TAMIL_EMOTA)}
