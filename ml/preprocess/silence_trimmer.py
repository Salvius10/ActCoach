import numpy

from preprocess.audio_converter import SAMPLE_RATE

FRAME_SAMPLES = 320
PADDING_SAMPLES = SAMPLE_RATE // 10
SILENCE_THRESHOLD_DECIBELS = -35
FULL_SCALE = 32768
MINIMUM_ENERGY = 1e-12


def trim_silence(samples: numpy.ndarray) -> numpy.ndarray:
    scaled_samples = samples.astype(numpy.float32) / FULL_SCALE
    frame_starts = range(0, len(scaled_samples) - FRAME_SAMPLES, FRAME_SAMPLES)
    frame_levels = numpy.array(
        [
            numpy.sqrt(numpy.mean(scaled_samples[start:start + FRAME_SAMPLES] ** 2) + MINIMUM_ENERGY)
            for start in frame_starts
        ]
    )
    relative_decibels = 20 * numpy.log10(frame_levels / frame_levels.max())
    spoken_frames = numpy.where(relative_decibels > SILENCE_THRESHOLD_DECIBELS)[0]
    first_sample = max(0, spoken_frames[0] * FRAME_SAMPLES - PADDING_SAMPLES)
    last_sample = (spoken_frames[-1] + 1) * FRAME_SAMPLES + PADDING_SAMPLES
    return samples[first_sample:last_sample]
