# Onboarding video

Re-records the narrated portal tour from the real app, so the video can be
regenerated whenever the portal changes. Nothing here is real data: a demo
dataset (`demo-data.js`) answers every Supabase and backend call, and a
"Demo data" badge sits on screen throughout.

It produces three cuts (see `CUTS` in `scenes.js`):

| File | For | Contents |
|---|---|---|
| `seeds-portal-for-families.mp4` | New families | Signing in, family portal |
| `seeds-portal-for-tutors.mp4` | New tutors | Signing in, tutor portal, Ask Seeds |
| `seeds-portal-tour.mp4` | Seeds team, demos | Everything, including the admin portal |

Each comes with a `.srt` caption file (the captions are also burned in).

## Files

- `scenes.js`: the script. Each beat is what the narrator says (`say`), an
  optional on-screen caption if it should read differently (`caption`), and
  what happens on screen meanwhile (`do`). Edit this to change the video.
- `harness.js`: the browser: route mocks, the drawn cursor, captions,
  chapter cards, and a CDP screencast capture.
- `demo-data.js`: the fictional families, tutors and lessons, dated
  relative to the day you record.
- `record.js`, `tts.py`, `build.py`: the three steps below.

Ask Seeds is shown with replies computed from the demo data (`assistantFor`
in `scenes.js`), because recording doesn't call the Anthropic API.

## Making the video

Needs: Node, Playwright's Chromium, Python 3 with `kokoro-onnx soundfile
numpy imageio-ffmpeg`, and the Kokoro model files `kokoro-v1.0.int8.onnx` and
`voices-v1.0.bin` (from the kokoro-onnx GitHub releases). The voice is
`bf_emma` (British English).

```bash
npm run build && npm run start   # the app, on localhost:3000
```

```bash
W=/tmp/seeds-video && mkdir -p $W
node scripts/onboarding-video/record.js script > $W/script.json
```

```bash
python scripts/onboarding-video/tts.py $W/script.json $W kokoro-v1.0.int8.onnx voices-v1.0.bin bf_emma
```

```bash
node scripts/onboarding-video/record.js record $W/durations.json $W/rec
```

```bash
python scripts/onboarding-video/build.py $W $W/rec $W/out "$(python -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())')"
```

The recording is paced by the narration, so run `tts.py` again whenever you
change any `say` text (unchanged clips are reused). If this repo pins an
older Playwright than the installed browser, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` to the Chromium binary.
