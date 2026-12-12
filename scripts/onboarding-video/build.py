"""Assembles the recorded frames and narration into finished videos.

    python build.py <ttsDir> <recDir> <outDir> <ffmpeg>

<ttsDir> is tts.py's output (audio/, clips.json), <recDir> is record.js's
(frames/, timeline.json). For every cut in scenes.js it writes <cut>.mp4
(1080p, H.264 + AAC) and <cut>.srt (the captions, for players and YouTube).
"""
import json
import os
import subprocess
import sys

import numpy as np
import soundfile as sf

FPS = 30
RATE = 24000


def run(ffmpeg, *args):
    subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def srt_time(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def build_segment(ffmpeg, seg, timeline, clips, tts_dir, rec_dir, work):
    start, end = seg["start"], seg["end"]
    frames = timeline["frames"]
    # The frame on screen when the segment starts, then every later one.
    first = max((i for i, f in enumerate(frames) if f["ts"] <= start), default=0)
    shown = [f for f in frames[first:] if f["ts"] < end]
    lines = []
    for i, f in enumerate(shown):
        t0 = max(f["ts"], start)
        t1 = shown[i + 1]["ts"] if i + 1 < len(shown) else end
        lines.append(f"file '{os.path.join(rec_dir, f['file'])}'\nduration {max(t1 - t0, 0.001):.4f}")
    lines.append(f"file '{os.path.join(rec_dir, shown[-1]['file'])}'")
    listing = os.path.join(work, f"{seg['id']}.txt")
    open(listing, "w").write("\n".join(lines) + "\n")

    length = end - start
    audio = np.zeros(int(length * RATE) + RATE, dtype=np.float32)
    for beat in timeline["beats"]:
        if beat["segment"] != seg["id"]:
            continue
        clip, rate = sf.read(os.path.join(tts_dir, "audio", clips[beat["id"]]), dtype="float32")
        assert rate == RATE, rate
        at = int((beat["start"] - start) * RATE)
        audio[at:at + len(clip)] += clip[: len(audio) - at]
    audio = audio[: int(length * RATE)]
    wav = os.path.join(work, f"{seg['id']}.wav")
    sf.write(wav, audio, RATE)

    out = os.path.join(work, f"{seg['id']}.mp4")
    run(ffmpeg, "-f", "concat", "-safe", "0", "-i", listing, "-i", wav,
        # Screencast JPEGs are full-range; players expect limited-range BT.709.
        "-vf", f"fps={FPS},scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p",
        "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-tune", "stillimage",
        # Speech at a comfortable, consistent loudness (-16 LUFS).
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-shortest", out)

    captions = [c for c in timeline["captions"] if start <= c["t"] < end]
    cues = []
    for i, c in enumerate(captions):
        if not c["text"]:
            continue
        t1 = captions[i + 1]["t"] if i + 1 < len(captions) else end
        cues.append((c["t"] - start, t1 - start, c["text"]))
    return out, length, cues


def main():
    tts_dir, rec_dir, out_dir = (os.path.abspath(p) for p in sys.argv[1:4])
    ffmpeg = sys.argv[4]
    timeline = json.load(open(os.path.join(rec_dir, "timeline.json")))
    clips = json.load(open(os.path.join(tts_dir, "clips.json")))
    script = json.load(open(os.path.join(tts_dir, "script.json")))
    work = os.path.join(out_dir, "work")
    os.makedirs(work, exist_ok=True)

    built = {}
    for seg in timeline["segments"]:
        built[seg["id"]] = build_segment(ffmpeg, seg, timeline, clips, tts_dir, rec_dir, work)
        print(f"  segment {seg['id']:<8} {built[seg['id']][1] / 60:4.1f} min")

    for cut, ids in script["cuts"].items():
        listing = os.path.join(work, f"{cut}.txt")
        open(listing, "w").write("".join(f"file '{built[i][0]}'\n" for i in ids))
        out = os.path.join(out_dir, f"{cut}.mp4")
        run(ffmpeg, "-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", "-movflags", "+faststart", out)
        offset, n, srt = 0.0, 0, []
        for i in ids:
            _, length, cues = built[i]
            for t0, t1, text in cues:
                n += 1
                srt.append(f"{n}\n{srt_time(offset + t0)} --> {srt_time(offset + t1)}\n{text}\n")
            offset += length
        open(os.path.join(out_dir, f"{cut}.srt"), "w").write("\n".join(srt))
        print(f"  {cut}.mp4  {offset / 60:4.1f} min")


if __name__ == "__main__":
    main()
