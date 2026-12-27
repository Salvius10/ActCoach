import argparse
import time

from shared.data_paths import DATA_FOLDER
from speech_synthesis_trial.gemini_speech_client import FreeLimitReached, synthesise_clip
from speech_synthesis_trial.google_cloud_project import read_api_key, require_free_project
from speech_synthesis_trial.trial_lines import TRIAL_LINES, TRIAL_VOICES, build_trial_clips

OUTPUT_FOLDER = DATA_FOLDER / "speech_synthesis_trial"
SECONDS_BETWEEN_REQUESTS = 21

parser = argparse.ArgumentParser()
parser.add_argument("project", help="Google Cloud project without billing")
parser.add_argument("--send", action="store_true", help="call the service; without this, only list the clips")
parser.add_argument("--voice", choices=TRIAL_VOICES, help="only this voice")
parser.add_argument("--language", choices=TRIAL_LINES, help="only this language")
arguments = parser.parse_args()
missing_clips = [
    clip
    for clip in build_trial_clips()
    if arguments.voice in (None, clip.voice)
    and arguments.language in (None, clip.language)
    and not (OUTPUT_FOLDER / clip.file_name).exists()
]

if arguments.send:
    require_free_project(arguments.project)
    api_key = read_api_key(arguments.project)
    OUTPUT_FOLDER.mkdir(parents=True, exist_ok=True)
    for position, clip in enumerate(missing_clips):
        if position:
            time.sleep(SECONDS_BETWEEN_REQUESTS)
        try:
            audio = synthesise_clip(clip, api_key)
        except FreeLimitReached as limit:
            print(f"Free limit reached after {position} clips. Run again later to continue.\n{limit}")
            break
        (OUTPUT_FOLDER / clip.file_name).write_bytes(audio)
        print(clip.file_name, flush=True)
else:
    for clip in missing_clips:
        print(f"{clip.file_name}: {clip.style}")
    print(f"{len(missing_clips)} requests prepared, none sent")
