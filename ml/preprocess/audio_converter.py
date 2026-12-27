import subprocess
from collections.abc import Sequence
from pathlib import Path
from tempfile import TemporaryDirectory

import imageio_ffmpeg
import numpy

from shared.pipeline_errors import DatasetIntegrityError

SAMPLE_RATE = 16000
TIMEOUT_SECONDS = 120


def convert_to_mono_samples(source_files: Sequence[Path]) -> list[numpy.ndarray]:
    with TemporaryDirectory(prefix="emotion-audio-") as temporary_folder:
        converted_files = [Path(temporary_folder) / f"{index}.pcm" for index in range(len(source_files))]
        command = [imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-nostdin"]
        for source_file in source_files:
            command += ["-i", str(source_file)]
        for index, converted_file in enumerate(converted_files):
            command += [
                "-map", f"{index}:a:0", "-ac", "1", "-ar", str(SAMPLE_RATE),
                "-c:a", "pcm_s16le", "-f", "s16le", str(converted_file),
            ]
        completed = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=TIMEOUT_SECONDS)
        if completed.returncode != 0:
            raise DatasetIntegrityError(f"Audio conversion failed: {completed.stderr.strip()}")
        return [numpy.fromfile(converted_file, dtype="<i2") for converted_file in converted_files]
