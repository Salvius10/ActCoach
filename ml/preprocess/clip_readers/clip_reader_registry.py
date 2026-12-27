from preprocess.clip_readers.bhardwaj_clip_reader import read_bhardwaj_clips
from shared.dataset_catalogue import HINDI_BHARDWAJ, HINDI_TINKHEDE, TAMIL_EMOTA
from preprocess.clip_readers.emota_clip_reader import read_emota_clips
from preprocess.clip_readers.tinkhede_clip_reader import read_tinkhede_clips

CLIP_READERS = {
    HINDI_BHARDWAJ.name: read_bhardwaj_clips,
    HINDI_TINKHEDE.name: read_tinkhede_clips,
    TAMIL_EMOTA.name: read_emota_clips,
}
