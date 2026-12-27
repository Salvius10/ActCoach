from pydantic import BaseModel, ConfigDict

from shared.dataset_models import Emotion, Gender

TRIAL_LINES = {
    "tamil": "நீ ஏன் இப்படி செய்தாய்? எனக்குத் தெரியவே இல்லை.",
    "hindi": "तुमने ऐसा क्यों किया? मुझे कुछ पता ही नहीं था।",
}

TRIAL_VOICES = {
    "ta-in-assistant-1": Gender.FEMALE,
    "ta-in-training-2": Gender.MALE,
    "hi-in-concierge-12": Gender.FEMALE,
    "hi-in-podcaster-8": Gender.MALE,
    "leda": Gender.FEMALE,
}

EMOTION_STYLES = {
    Emotion.ANGRY: "furious, tense and forceful, voice raised at someone who betrayed you",
    Emotion.HAPPY: "overjoyed, bright and smiling, delighted by a wonderful surprise",
    Emotion.SAD: "heartbroken, quiet and slow, close to tears",
    Emotion.FEAR: "terrified, trembling and breathless, afraid of being heard",
    Emotion.NEUTRAL: "neutral, calm and even, with no emotion",
}


class TrialClip(BaseModel):
    model_config = ConfigDict(frozen=True)

    language: str
    emotion: Emotion
    text: str
    style: str
    voice: str
    voice_gender: Gender

    @property
    def file_name(self) -> str:
        return f"{self.voice}_{self.language}_{self.emotion}.wav"


def build_trial_clips() -> list[TrialClip]:
    return [
        TrialClip(
            language=language, emotion=emotion, text=text, style=style, voice=voice, voice_gender=voice_gender
        )
        for voice, voice_gender in TRIAL_VOICES.items()
        for language, text in TRIAL_LINES.items()
        for emotion, style in EMOTION_STYLES.items()
    ]
