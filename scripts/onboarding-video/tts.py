"""Narration for the onboarding video, with Kokoro (open-weights, runs locally).

    python tts.py <script.json> <outDir> <model.onnx> <voices.bin> [voice]

Writes one WAV per beat into <outDir>/audio/ and <outDir>/durations.json,
which record.js uses to pace the screen recording. A clip is only
regenerated when its text or voice changes.
"""
import hashlib
import json
import os
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

SPEED = 1.0
LANG = "en-gb"


def main():
    script_path, out_dir, model, voices = sys.argv[1:5]
    voice = sys.argv[5] if len(sys.argv) > 5 else "bf_emma"
    beats = json.load(open(script_path))["beats"]
    audio_dir = os.path.join(out_dir, "audio")
    os.makedirs(audio_dir, exist_ok=True)
    kokoro = Kokoro(model, voices)
    durations = {}
    clips = {}
    for beat in beats:
        text = beat["text"].replace("’", "'")
        digest = hashlib.sha1(f"{voice}|{SPEED}|{text}".encode()).hexdigest()[:10]
        path = os.path.join(audio_dir, f"{beat['key']}.{digest}.wav")
        if not os.path.exists(path):
            samples, rate = kokoro.create(text, voice=voice, speed=SPEED, lang=LANG)
            sf.write(path, samples, rate)
        info = sf.info(path)
        clips[beat["key"]] = os.path.basename(path)
        durations[beat["key"]] = round(info.frames / info.samplerate, 3)
        print(f"  {beat['key']:<28} {durations[beat['key']]:5.1f}s")
    json.dump(durations, open(os.path.join(out_dir, "durations.json"), "w"), indent=1)
    json.dump(clips, open(os.path.join(out_dir, "clips.json"), "w"), indent=1)
    print(f"  total {sum(durations.values()) / 60:.1f} min")


if __name__ == "__main__":
    main()
