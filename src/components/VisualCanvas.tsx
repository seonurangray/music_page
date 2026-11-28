import { useEffect, useRef, type RefObject } from "react";
import type { AudioPlayer } from "../audio/useAudio.ts";
import { sizeCanvas, diamond, noise, blue } from "../visuals/drawing.ts";

export type VisualMode = "orbit" | "wave" | "bloom";
interface Props {
  player: AudioPlayer;
  mode: VisualMode;
  intensity: number;
  reducedMotion: boolean;
}

export function PixelField({ player, mode, intensity, reducedMotion }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef({ mode, intensity, reducedMotion });
  state.current = { mode, intensity, reducedMotion };
  useEffect(() => {
    let raf = 0,
      previous = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - previous < (state.current.reducedMotion ? 100 : 32)) return;
      previous = now;
      const c = ref.current && sizeCanvas(ref.current);
      if (!c) return;
      const { ctx, width: w, height: h } = c,
        a = player.live.current;
      const t = state.current.reducedMotion
        ? 0
        : player.audioRef.current?.currentTime || 0;
      const strength = state.current.intensity,
        e = a.energy * strength;
      const size = Math.max(6, Math.min(9, w / 92)),
        nx = Math.ceil(w / size),
        ny = Math.ceil(h / size);
      ctx.fillStyle = "#b6c4df";
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const x = i * size + size / 2,
            y = j * size + size / 2;
          ctx.globalAlpha = 0.42;
          diamond(ctx, x, y, 0.8);
        }
      ctx.globalAlpha = 1;
      const rotation = t * 0.035 + 0.15,
        co = Math.cos(rotation),
        si = Math.sin(rotation);
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const x = i * size + size / 2,
            y = j * size + size / 2;
          const px = (x / w - 0.47) * 2.4,
            py = (y / h - 0.5) * 2.2;
          const rx = px * co - py * si,
            ry = px * si + py * co;
          const angle = Math.atan2(ry, rx),
            radius = Math.hypot(rx, ry),
            n = noise(i, j);
          let field = 0;
          if (state.current.mode === "orbit") {
            const boundary =
              0.43 +
              Math.sin(angle * 3 + t * 0.42) * 0.1 +
              Math.cos(angle * 5 - t * 0.27) * 0.065 +
              e * 0.25;
            const core = boundary - radius;
            const ribbon =
              0.07 +
              e * 0.12 -
              Math.abs(ry + Math.sin(rx * 3.6 + t * 0.5) * 0.2);
            field = Math.max(core, ribbon * (1 - Math.abs(rx)));
            if (Math.abs(rx) > 0.95) field = -1;
          } else if (state.current.mode === "wave") {
            const wave =
              Math.sin(rx * 5 + t * 0.8) * (0.18 + e * 0.26) +
              Math.sin(rx * 10 - t) * 0.08;
            field = 0.12 + e * 0.16 - Math.abs(ry - wave);
            if (Math.abs(rx) > 1) field = -1;
          } else {
            field =
              0.43 +
              Math.cos(angle * 7 + t * 0.2) * (0.1 + e * 0.12) +
              Math.sin(radius * 12 - t) * 0.07 -
              radius;
          }
          const scatter = n * 0.07 - 0.025;
          if (field + scatter > 0) {
            const vivid = field > 0.1 && n > 0.52;
            ctx.fillStyle = vivid ? "#246cf9" : "#8da7f0";
            ctx.globalAlpha = Math.min(0.9, 0.4 + field * 2 + n * 0.25);
            diamond(ctx, x, y, size * (0.43 + n * 0.18));
            if (n > 0.975) {
              ctx.fillStyle = "#fff";
              ctx.globalAlpha = 0.9;
              diamond(ctx, x, y, size * 0.2);
            }
          } else if (field > -0.12 && n > 0.78) {
            ctx.fillStyle = "#89a8f4";
            ctx.globalAlpha = 0.25;
            diamond(ctx, x, y, size * 0.22);
          }
        }
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "#a8b8d4";
      ctx.lineWidth = 0.6;
      const cx = w * 0.47,
        cy = h * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy);
      ctx.lineTo(cx + 13, cy);
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx, cy + 13);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    draw(0);
    return () => cancelAnimationFrame(raf);
  }, [player.audioRef, player.live]);
  return (
    <canvas
      ref={ref}
      className="pixel-canvas"
      aria-label="음악에 반응하는 파란색 픽셀 패턴"
      role="img"
    />
  );
}

export function Spectrum({
  player,
  reducedMotion,
}: Pick<Props, "player" | "reducedMotion">) {
  const ref = useRef<HTMLCanvasElement>(null),
    reduced = useRef(reducedMotion);
  reduced.current = reducedMotion;
  useEffect(() => {
    let raf = 0,
      previous = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - previous < (reduced.current ? 100 : 40)) return;
      previous = now;
      const c = ref.current && sizeCanvas(ref.current);
      if (!c) return;
      const { ctx, width: w, height: h } = c;
      const left = 30,
        right = w - 12,
        top = 12,
        bottom = h - 23,
        live = player.live.current,
        frequencies = live.frequencies;
      const minFrequency = 32,
        maxFrequency = Math.min(20000, live.sampleRate / 2);
      const frequencyX = (hz: number) =>
        left +
        (Math.log2(hz / minFrequency) /
          Math.log2(maxFrequency / minFrequency)) *
          (right - left);
      ctx.strokeStyle = "#e3e8ef";
      ctx.lineWidth = 0.6;
      for (let i = 0; i < 5; i++) {
        const y = top + ((bottom - top) * i) / 4;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const x = left + ((right - left) * i) / 6;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
      }
      const gradient = ctx.createLinearGradient(0, top, 0, bottom);
      gradient.addColorStop(0, "#367df975");
      gradient.addColorStop(1, "#367df904");
      for (let layer = 3; layer >= 0; layer--) {
        ctx.beginPath();
        ctx.moveTo(left, bottom);
        for (let i = 0; i <= 160; i++) {
          const ratio = i / 160;
          const bin = Math.min(
            frequencies.length - 1,
            Math.max(
              1,
              Math.round(
                (minFrequency *
                  (maxFrequency / minFrequency) ** ratio *
                  live.fftSize) /
                  live.sampleRate,
              ),
            ),
          );
          const value = frequencies[bin] / 255;
          const y = bottom - value * (bottom - top) * (1 - layer * 0.1);
          ctx.lineTo(left + ratio * (right - left), y);
        }
        ctx.lineTo(right, bottom);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle =
          layer === 0 ? blue : `rgba(113,150,227,${0.5 - layer * 0.1})`;
        ctx.lineWidth = layer === 0 ? 1.25 : 0.8;
        ctx.stroke();
      }
      ctx.font = '9px "IBM Plex Mono", monospace';
      ctx.fillStyle = "#929ca9";
      ctx.font = '8px "IBM Plex Mono", monospace';
      const dbLabel = (db: number) => `${Math.round(db)}`.replace("-", "−");
      ctx.fillText(dbLabel(live.minDecibels), 1, bottom + 3);
      ctx.fillText(
        dbLabel((live.minDecibels + live.maxDecibels) / 2),
        6,
        top + (bottom - top) / 2,
      );
      ctx.fillText(dbLabel(live.maxDecibels), 6, top + 3);
      [32, 125, 500, 2000, 8000, 16000]
        .filter((hz) => hz <= maxFrequency)
        .forEach((hz) =>
          ctx.fillText(
            hz >= 1000 ? `${hz / 1000}k` : `${hz}`,
            frequencyX(hz) - 4,
            h - 5,
          ),
        );
    };
    draw(0);
    return () => cancelAnimationFrame(raf);
  }, [player.live]);
  return (
    <canvas
      ref={ref}
      className="spectrum-canvas"
      aria-label="실시간 주파수 스펙트럼"
      role="img"
    />
  );
}

export function SignalMonitor({
  player,
  reducedMotion,
}: Pick<Props, "player" | "reducedMotion">) {
  const ref = useRef<HTMLCanvasElement>(null),
    reduced = useRef(reducedMotion);
  reduced.current = reducedMotion;
  useEffect(() => {
    let raf = 0,
      previous = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - previous < (reduced.current ? 100 : 50)) return;
      previous = now;
      const c = ref.current && sizeCanvas(ref.current);
      if (!c) return;
      const { ctx, width: w, height: h } = c;
      const a = player.live.current;
      const gap = 6,
        gridSize = Math.min(h - 14, w * 0.36),
        cell = (gridSize - gap * 3) / 4,
        gx = w - gridSize - 3;
      for (let r = 0; r < 4; r++)
        for (let col = 0; col < 4; col++) {
          const index = r * 4 + col,
            bin = 3 + index * 6;
          const v = a.frequencies[bin] / 255;
          ctx.fillStyle =
            v > 0.35 ? `rgba(54,105,241,${0.25 + v * 0.65})` : "#eef1f6";
          ctx.fillRect(
            gx + col * (cell + gap),
            7 + r * (cell + gap),
            cell,
            cell,
          );
          ctx.strokeStyle = "#d6deeb";
          ctx.lineWidth = 0.6;
          ctx.strokeRect(
            gx + col * (cell + gap),
            7 + r * (cell + gap),
            cell,
            cell,
          );
          if (v > 0.55) {
            ctx.strokeStyle = "#ffffff90";
            ctx.strokeRect(
              gx + col * (cell + gap) + 3,
              10 + r * (cell + gap),
              cell - 6,
              cell - 6,
            );
          }
        }
      const width = gx - 20;
      const values = [a.bass, a.mid, a.treble];
      ["LOW", "MID", "HIGH"].forEach((label, row) => {
        const y = 14 + (row * (h - 18)) / 3;
        ctx.font = '9px "IBM Plex Mono",monospace';
        ctx.fillStyle = "#7c8899";
        ctx.fillText(label, 2, y + 7);
        for (let i = 0; i < 19; i++) {
          ctx.fillStyle = i / 19 < values[row] ? "#678ded" : "#e5eaf2";
          ctx.fillRect(
            39 + (i * (width - 39)) / 19,
            y,
            Math.max(2, (width - 39) / 19 - 2),
            11,
          );
        }
        ctx.fillStyle = "#a2adbc";
        ctx.fillText(
          `${Math.round(values[row] * 100)}`.padStart(2, "0"),
          width - 12,
          y + 25,
        );
      });
    };
    draw(0);
    return () => cancelAnimationFrame(raf);
  }, [player.live]);
  return (
    <canvas
      ref={ref}
      className="signal-canvas"
      role="img"
      aria-label="저음·중음·고음 에너지와 반응형 격자"
    />
  );
}

export function Waveform({ player }: { player: AudioPlayer }) {
  const ref = useRef<HTMLCanvasElement>(null),
    data = useRef(player.analysis);
  data.current = player.analysis;
  useEffect(() => {
    let raf = 0,
      previous = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - previous < 90) return;
      previous = now;
      const c = ref.current && sizeCanvas(ref.current);
      if (!c) return;
      const { ctx, width: w, height: h } = c;
      const waveform = data.current?.waveform;
      const audio = player.audioRef.current;
      const duration =
        Number.isFinite(audio?.duration) && audio!.duration > 0
          ? audio!.duration
          : data.current?.duration || 1;
      const position = Math.min(
        1,
        Math.max(0, (audio?.currentTime || 0) / duration),
      );
      if (!waveform) {
        ctx.fillStyle = "#d5ddeb";
        ctx.fillRect(0, h / 2 - 1, w, 2);
        ctx.fillStyle = blue;
        ctx.fillRect(0, h / 2 - 1, position * w, 2);
        ctx.beginPath();
        ctx.arc(
          Math.max(3, Math.min(w - 3, position * w)),
          h / 2,
          3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        return;
      }
      const bars = Math.floor(w / 3);
      for (let i = 0; i < bars; i++) {
        const index = Math.floor((i / bars) * waveform.length),
          v = waveform[index] || 0;
        ctx.fillStyle = i / bars <= position ? blue : "#c6cfdf";
        const bh = Math.max(2, v * (h - 4));
        ctx.fillRect(i * 3, (h - bh) / 2, 1.5, bh);
      }
      ctx.fillStyle = blue;
      ctx.fillRect(position * w, 0, 1, h);
    };
    draw(0);
    return () => cancelAnimationFrame(raf);
  }, [player.audioRef]);
  return <canvas className="waveform" ref={ref} aria-hidden="true" />;
}
