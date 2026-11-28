export interface Pitch {
  midi: number;
  strength: number;
}
export interface NoteEvent {
  midi: number;
  start: number;
  duration: number;
  strength: number;
}
export interface TrackAnalysis {
  duration: number;
  waveform: number[];
  notes: NoteEvent[];
  envelope: number[];
  hopSeconds: number;
}

export function clampTime(value: number, duration: number): number {
  return Math.min(
    Math.max(Number.isFinite(value) ? value : 0, 0),
    Number.isFinite(duration) ? Math.max(0, duration) : 0,
  );
}
export function frequencyToMidi(frequency: number): number | null {
  return frequency > 0 && Number.isFinite(frequency)
    ? Math.round(69 + 12 * Math.log2(frequency / 440))
    : null;
}
export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function fftMagnitudes(samples: Float32Array): Float32Array {
  const n = samples.length;
  if (!n || n & (n - 1)) throw new Error("FFT requires a power-of-two window");
  const real = new Float64Array(n),
    imaginary = new Float64Array(n);
  for (let i = 0; i < n; i++)
    real[i] = samples[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [real[i], real[j]] = [real[j], real[i]];
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = (-2 * Math.PI) / length,
      wr = Math.cos(angle),
      wi = Math.sin(angle);
    for (let i = 0; i < n; i += length) {
      let ur = 1,
        ui = 0;
      for (let j = 0; j < length / 2; j++) {
        const a = i + j,
          b = a + length / 2;
        const vr = real[b] * ur - imaginary[b] * ui,
          vi = real[b] * ui + imaginary[b] * ur;
        real[b] = real[a] - vr;
        imaginary[b] = imaginary[a] - vi;
        real[a] += vr;
        imaginary[a] += vi;
        [ur, ui] = [ur * wr - ui * wi, ur * wi + ui * wr];
      }
    }
  }
  return Float32Array.from(
    { length: n / 2 },
    (_, i) => Math.hypot(real[i], imaginary[i]) / n,
  );
}

export function analyzeFrame(
  samples: Float32Array,
  sampleRate: number,
): { energy: number; pitches: Pitch[] } {
  let sum = 0;
  for (const v of samples) sum += v * v;
  const energy = Math.sqrt(sum / samples.length);
  if (energy < 0.006) return { energy, pitches: [] };
  const spectrum = fftMagnitudes(samples),
    peaks: { midi: number; magnitude: number }[] = [];
  const low = Math.ceil((65 * samples.length) / sampleRate),
    high = Math.min(
      spectrum.length - 1,
      Math.ceil((2100 * samples.length) / sampleRate),
    );
  for (let i = low; i < high; i++) {
    if (spectrum[i] <= spectrum[i - 1] || spectrum[i] <= spectrum[i + 1])
      continue;
    const a = Math.log(spectrum[i - 1] + 1e-10),
      b = Math.log(spectrum[i] + 1e-10),
      c = Math.log(spectrum[i + 1] + 1e-10);
    const correction = Math.max(
      -0.5,
      Math.min(0.5, (a - c) / (2 * (a - 2 * b + c) || 1)),
    );
    const midi = frequencyToMidi(
      ((i + correction) * sampleRate) / samples.length,
    );
    if (midi !== null && midi >= 36 && midi <= 96)
      peaks.push({ midi, magnitude: spectrum[i] });
  }
  peaks.sort((a, b) => b.magnitude - a.magnitude);
  const max = peaks[0]?.magnitude || 1,
    pitches: Pitch[] = [];
  for (const peak of peaks) {
    if (peak.magnitude < max * 0.2 || pitches.length >= 5) break;
    if (!pitches.some((p) => p.midi === peak.midi))
      pitches.push({
        midi: peak.midi,
        strength: Math.min(1, peak.magnitude / max),
      });
  }
  return { energy, pitches };
}

export function createWaveform(samples: Float32Array, bins: number): number[] {
  if (bins <= 0) return [];
  return Array.from({ length: bins }, (_, b) => {
    const start = Math.floor((b * samples.length) / bins),
      end = Math.floor(((b + 1) * samples.length) / bins);
    let peak = 0;
    for (let i = start; i < end; i++)
      peak = Math.max(peak, Math.abs(samples[i]));
    return peak;
  });
}

export function analyzeTrack(
  samples: Float32Array,
  sampleRate: number,
  progress?: (value: number) => void,
): TrackAnalysis {
  const hop = 1024,
    size = 4096,
    hopSeconds = hop / sampleRate;
  const notes: NoteEvent[] = [],
    envelope: number[] = [],
    active = new Map<number, NoteEvent>();
  const window = new Float32Array(size);
  for (let start = 0; start < samples.length; start += hop) {
    window.fill(0);
    window.set(samples.subarray(start, Math.min(start + size, samples.length)));
    const frame = analyzeFrame(window, sampleRate),
      time = start / sampleRate;
    envelope.push(Math.round(frame.energy * 10000) / 10000);
    const seen = new Set<number>();
    for (const pitch of frame.pitches) {
      seen.add(pitch.midi);
      const existing = active.get(pitch.midi);
      if (existing) {
        existing.duration = time + hopSeconds - existing.start;
        existing.strength = Math.max(existing.strength, pitch.strength);
      } else {
        active.set(pitch.midi, {
          midi: pitch.midi,
          start: time,
          duration: hopSeconds,
          strength: pitch.strength,
        });
      }
    }
    for (const [midi, note] of active)
      if (!seen.has(midi)) {
        if (note.duration >= hopSeconds * 2) notes.push(note);
        active.delete(midi);
      }
    if (start % (hop * 100) === 0) progress?.(start / samples.length);
  }
  for (const note of active.values())
    if (note.duration >= hopSeconds * 2) notes.push(note);
  const duration = samples.length / sampleRate;
  return {
    duration,
    waveform: createWaveform(samples, 1200),
    notes: notes.map((n) => ({
      ...n,
      start: +n.start.toFixed(3),
      duration: +Math.min(n.duration, duration - n.start).toFixed(3),
      strength: +n.strength.toFixed(2),
    })),
    envelope,
    hopSeconds,
  };
}

export function resampleMono(
  channels: Float32Array[],
  sampleRate: number,
  targetRate = 11025,
): Float32Array {
  const length = channels[0]?.length || 0;
  const ratio = sampleRate / targetRate;
  const output = new Float32Array(Math.floor(length / ratio));
  for (let i = 0; i < output.length; i++) {
    const p = Math.min(length - 1, Math.floor(i * ratio));
    for (const channel of channels) output[i] += channel[p] / channels.length;
  }
  return output;
}
