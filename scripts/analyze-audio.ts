import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { analyzeTrack } from "../src/audio/signal.ts";

const file = process.argv[2] || "public/audio/king-gnu-hakujitsu.mp3";
const output = process.argv[3] || "public/audio/hakujitsu-analysis.json";
const decoded = spawnSync(
  "ffmpeg",
  [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    file,
    "-f",
    "f32le",
    "-ac",
    "1",
    "-ar",
    "11025",
    "pipe:1",
  ],
  { maxBuffer: 100 * 1024 * 1024 },
);
if (decoded.status !== 0) throw new Error(decoded.stderr.toString());
const bytes = decoded.stdout;
const samples = new Float32Array(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
);
const analysis = analyzeTrack(samples, 11025);
fs.writeFileSync(output, JSON.stringify(analysis));
console.log(
  JSON.stringify({
    output,
    duration: analysis.duration,
    notes: analysis.notes.length,
    waveform: analysis.waveform.length,
  }),
);
