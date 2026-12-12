#!/usr/bin/env node
// Records the onboarding video's screen track.
//
//   node record.js script                 → prints the narration as JSON (for tts.py)
//   node record.js record <durations.json> <outDir> [baseURL]
//
// The recording is paced by the narration: every beat lasts as long as its
// audio clip, so tts.py has to run first. See README.md for the whole flow.
const fs = require('fs');
const path = require('path');
const { Recorder, sleep } = require('./harness');
const { buildDemo } = require('./demo-data');
const { SEGMENTS, CUTS, assistantFor } = require('./scenes');

const key = (seg, beat) => `${seg.id}.${beat.id}`;

function script() {
  const beats = [];
  for (const seg of SEGMENTS) for (const b of seg.beats) beats.push({ key: key(seg, b), text: b.say });
  return { beats, cuts: CUTS };
}

async function record(durationsFile, outDir, baseURL) {
  const durations = JSON.parse(fs.readFileSync(durationsFile, 'utf8'));
  const demo = buildDemo(new Date());
  const r = new Recorder({ baseURL, outDir, demo, assistant: assistantFor(demo) });
  await r.start();
  // Land somewhere real before the first frame, so the video never opens on a
  // blank page.
  await r.goto('/');
  await sleep(1500);
  await r.beginCapture();
  await sleep(300);

  for (const seg of SEGMENTS) {
    r.segment(seg.id);
    for (const b of seg.beats) {
      const k = key(seg, b);
      if (!(k in durations)) throw new Error(`No narration clip for ${k}: run tts.py again`);
      process.stdout.write(`  ${k} (${durations[k].toFixed(1)}s)\n`);
      await r.beat({
        id: k, caption: b.caption || b.say, duration: durations[k], chapter: b.chapter,
        action: b.do ? async (rec) => {
          try { await b.do(rec); } catch (err) { console.warn(`    ! ${k}: ${err.message.split('\n')[0]}`); }
        } : null,
      });
    }
    // A short breath at the end of each segment, so cuts aren't abrupt.
    await r.caption('');
    await sleep(700);
  }
  await r.stop();
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'script') {
  process.stdout.write(JSON.stringify(script(), null, 1));
} else if (cmd === 'record') {
  const [durations, outDir, baseURL = 'http://localhost:3000'] = args;
  if (!durations || !outDir) { console.error('usage: record.js record <durations.json> <outDir> [baseURL]'); process.exit(2); }
  record(durations, path.resolve(outDir), baseURL).catch((err) => { console.error(err); process.exit(1); });
} else {
  console.error('usage: record.js script | record <durations.json> <outDir> [baseURL]');
  process.exit(2);
}
