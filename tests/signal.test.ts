import { test } from "node:test";
import assert from "node:assert/strict";
import {
  frequencyToMidi,
  midiToFrequency,
  analyzeFrame,
  createWaveform,
  clampTime,
} from "../src/audio/signal.ts";

test("converts concert A between frequency and MIDI", () => {
  assert.equal(frequencyToMidi(440), 69);
  assert.equal(midiToFrequency(69), 440);
  assert.equal(frequencyToMidi(0), null);
});

test("detects the actual A4 peak in a sampled sine wave", () => {
  const samples = Float32Array.from(
    { length: 4096 },
    (_, i) => Math.sin((2 * Math.PI * 440 * i) / 11025) * 0.6,
  );
  const frame = analyzeFrame(samples, 11025);
  assert.ok(
    frame.pitches.some((p) => p.midi === 69),
    JSON.stringify(frame.pitches),
  );
  assert.ok(frame.energy > 0.3 && frame.energy < 0.5);
});

test("silence has no notes and no non-finite measurements", () => {
  const frame = analyzeFrame(new Float32Array(4096), 11025);
  assert.deepEqual(frame.pitches, []);
  assert.equal(frame.energy, 0);
});

test("waveform preserves short transients and handles an empty input", () => {
  const samples = new Float32Array(100);
  samples[37] = -0.8;
  const waveform = createWaveform(samples, 10);
  assert.ok(Math.abs(waveform[3] - 0.8) < 1e-6);
  assert.equal(waveform.length, 10);
  assert.deepEqual(createWaveform(new Float32Array(), 3), [0, 0, 0]);
});

test("seeking clamps invalid and out-of-range values", () => {
  assert.equal(clampTime(-20, 280), 0);
  assert.equal(clampTime(300, 280), 280);
  assert.equal(clampTime(Number.NaN, 280), 0);
  assert.equal(clampTime(10, Number.NaN), 0);
});
