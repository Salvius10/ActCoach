from collections.abc import Sequence
from functools import cache
from itertools import batched, chain
from pathlib import Path

import numpy
import opensmile
import soundfile
from joblib import Parallel, delayed

from shared.checksums import bytes_sha256
from shared.dataset_models import ProcessedClip
from shared.pipeline_errors import DatasetIntegrityError
from shared.worker_count import WORKER_COUNT

CLIPS_PER_BATCH = 50


@cache
def load_extractor() -> opensmile.Smile:
    return opensmile.Smile(opensmile.FeatureSet.eGeMAPSv02, opensmile.FeatureLevel.Functionals)


def acoustic_feature_names() -> list[str]:
    return list(load_extractor().feature_names)


def extract_acoustic_features(clips: Sequence[ProcessedClip], processed_folder: Path) -> numpy.ndarray:
    batches = Parallel(n_jobs=WORKER_COUNT)(
        delayed(extract_batch)(batch, processed_folder) for batch in batched(clips, CLIPS_PER_BATCH)
    )
    return numpy.array(list(chain.from_iterable(batches)))


def extract_batch(clips: Sequence[ProcessedClip], processed_folder: Path) -> list[numpy.ndarray]:
    return [extract_clip(clip, processed_folder) for clip in clips]


def extract_clip(clip: ProcessedClip, processed_folder: Path) -> numpy.ndarray:
    audio_path = processed_folder / clip.processed_file
    stored_samples, sample_rate = soundfile.read(audio_path, dtype="int16")
    if bytes_sha256(stored_samples.tobytes()) != clip.processed_audio_sha256:
        raise DatasetIntegrityError(f"{audio_path} differs from the manifest, run preprocessing again")
    samples = soundfile.read(audio_path, dtype="float32")[0]
    features = load_extractor().process_signal(samples, sample_rate).to_numpy(dtype=float)[0]
    if not numpy.isfinite(features).all():
        raise DatasetIntegrityError(f"{audio_path} gave features that are not finite numbers")
    return features
