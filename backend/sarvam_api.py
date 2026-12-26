import base64, json, os
from sarvamai import SarvamAI

_client = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"], timeout=30)
VOICES = {"ta-IN": "aravind_ta_suspense", "hi-IN": "mukul_hi_suspense", "en-IN": "varun_en_suspense"}
_enum = lambda *v: {"type": "string", "enum": list(v)}
_obj = lambda **p: {"type": "object", "properties": p, "required": list(p), "additionalProperties": False}
_num, _str = {"type": "number"}, {"type": "string"}

STYLE = _obj(name=_str, pitch=_enum("lower", "normal", "higher"), pace=_enum("slower", "normal", "faster"),
             pauses=_enum("few", "some", "many"), loudness=_enum("softer", "normal", "louder"),
             strength=_enum("low", "medium", "high"), pause_before_word={"type": "integer"},
             emotions=_obj(angry=_num, happy=_num, sad=_num, fear=_num))
SCENE = _obj(title=_str, setup=_str, character=_str, partner_line=_str, dialogue=_str,
             styles={"type": "array", "items": STYLE})
TIPS = _obj(praise=_str, tips={"type": "array", "items": _str})


def ask(system: str, user: str, name: str, schema: dict, think: bool) -> dict:
    r = _client.chat.completions(
        # BUILD.md had 4000. Live test (26 Dec): valid scenes use <=550 tokens, but the model sometimes loops on
        # whitespace until max_tokens. 1500 makes that failure cheap and fast; the caller retries, then falls back.
        model="sarvam-105b", max_tokens=1500 if think else 600,
        reasoning_effort="low" if think else None,      # None switches reasoning off, which is faster
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        response_format={"type": "json_schema", "json_schema": {"name": name, "strict": True, "schema": schema}})
    return json.loads(r.choices[0].message.content)


def transcribe(wav: str, language: str) -> list[dict]:
    with open(wav, "rb") as f:
        r = _client.speech_to_text.transcribe(file=("take.wav", f, "audio/wav"), model="saaras:v4", mode="verbatim",
                                              language_code=language, timestamp_granularity="word")
    return [{"text": w.text, "start": w.start, "end": w.end} for w in r.words or []]


def speak(text: str, language: str) -> bytes:
    r = _client.text_to_speech.convert(text=text, language_code=language, model="bulbul:v4-flash",
                                       speaker=VOICES[language], temperature=.8, output_audio_codec="wav")
    return base64.b64decode(r.audios[0])
