import numpy
import soundfile


def create_tone(seconds, sample_rate=16000, frequency=220):
    times = numpy.arange(int(seconds * sample_rate)) / sample_rate
    return 0.5 * numpy.sin(2 * numpy.pi * frequency * times)


def write_audio(audio_path, samples, sample_rate=16000):
    audio_path.parent.mkdir(parents=True, exist_ok=True)
    soundfile.write(audio_path, samples, sample_rate, subtype="PCM_16")
