import { useEffect, useRef, useState } from "react";
import { Minus, Plus, LoaderCircle } from "lucide-react";
import type { AudioPlayer } from "../audio/useAudio.ts";
import { sizeCanvas } from "../visuals/drawing.ts";

export default function PianoRoll({
  player,
  reducedMotion,
}: {
  player: AudioPlayer;
  reducedMotion: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [span, setSpan] = useState(16);
  const latest = useRef({ analysis: player.analysis, span, reducedMotion });
  latest.current = { analysis: player.analysis, span, reducedMotion };
  useEffect(() => {
    let raf = 0,
      previous = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - previous < (latest.current.reducedMotion ? 100 : 40)) return;
      previous = now;
      const c = canvas.current && sizeCanvas(canvas.current);
      if (!c) return;
      const { ctx, width: w, height: h } = c;
      const top = 25,
        bottom = h - 8,
        left = 38,
        right = w - 14,
        row = (bottom - top) / 61;
      const time = player.audioRef.current?.currentTime || 0,
        seconds = latest.current.span,
        start = time - seconds * 0.23;
      const xFor = (value: number) =>
        left + ((value - start) / seconds) * (right - left);
      ctx.font = '9px "IBM Plex Mono",monospace';
      ctx.textBaseline = "middle";
      for (let midi = 36; midi <= 96; midi++) {
        const y = bottom - (midi - 35) * row,
          isBlack = [1, 3, 6, 8, 10].includes(midi % 12);
        ctx.fillStyle = isBlack ? "#eef1f6" : "#fafbfd";
        ctx.fillRect(left, y, right - left, row);
        ctx.strokeStyle = "#e0e6ee";
        ctx.lineWidth = 0.45;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        ctx.fillStyle = isBlack ? "#8792a3" : "#f8f9fc";
        ctx.fillRect(4, y + 0.5, isBlack ? 13 : 21, Math.max(1, row - 0.7));
        if (midi % 12 === 0) {
          ctx.fillStyle = "#7b879b";
          ctx.font = '8px "IBM Plex Mono",monospace';
          ctx.fillText(`C${Math.floor(midi / 12) - 1}`, 25, y + row / 2);
        }
      }
      const step = seconds > 20 ? 4 : 2;
      for (
        let t = Math.ceil(start / step) * step;
        t < start + seconds;
        t += step
      ) {
        const x = xFor(t);
        ctx.strokeStyle = "#d8e0ed";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        if (t >= 0) {
          ctx.fillStyle = "#9aa5b5";
          ctx.font = '9px "IBM Plex Mono",monospace';
          ctx.fillText(
            `${Math.floor(t / 60)}:${`${t % 60}`.padStart(2, "0")}`,
            x + 4,
            11,
          );
        }
      }
      const analysis = latest.current.analysis;
      if (analysis) {
        for (const note of analysis.notes) {
          if (
            note.midi < 36 ||
            note.midi > 96 ||
            note.start + note.duration < start ||
            note.start > start + seconds
          )
            continue;
          const x = Math.max(left, xFor(note.start)),
            end = Math.min(right, xFor(note.start + note.duration)),
            y = bottom - (note.midi - 35) * row;
          const active =
            note.start <= time && note.start + note.duration >= time;
          ctx.fillStyle = active
            ? "#0759ed"
            : note.start < time
              ? "#95afe5"
              : `rgba(126,139,192,${0.3 + note.strength * 0.5})`;
          ctx.fillRect(
            x,
            y + 0.6,
            Math.max(2, end - x),
            Math.max(1.4, row - 1.2),
          );
          if (active) {
            ctx.fillStyle = "#0759ed";
            ctx.fillRect(4, y, 21, row);
          }
        }
      }
      const playX = xFor(time);
      ctx.strokeStyle = "#0759ed";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(playX, top - 7);
      ctx.lineTo(playX, bottom);
      ctx.stroke();
      ctx.fillStyle = "#0759ed";
      ctx.beginPath();
      ctx.moveTo(playX - 4, top - 10);
      ctx.lineTo(playX + 4, top - 10);
      ctx.lineTo(playX, top - 5);
      ctx.fill();
    };
    draw(0);
    return () => cancelAnimationFrame(raf);
  }, [player.audioRef]);
  return (
    <section className="panel piano-panel" aria-labelledby="piano-title">
      <div className="panel-heading">
        <div className="panel-label">
          <span className="tiny-square" />
          <h2 id="piano-title">NOTE TIMELINE</h2>
          <span
            className="subtle-badge"
            title="MP3의 주파수 피크에서 분석한 추정 음높이이며 원본 MIDI가 아닙니다."
          >
            추정 음높이
          </span>
        </div>
        <div className="zoom-controls">
          <button
            className="icon-button small"
            aria-label="타임라인 축소"
            onClick={() => setSpan((s) => Math.min(32, s + 4))}
            disabled={span >= 32}
          >
            <Minus size={12} />
          </button>
          <span>{span}s</span>
          <button
            className="icon-button small"
            aria-label="타임라인 확대"
            onClick={() => setSpan((s) => Math.max(8, s - 4))}
            disabled={span <= 8}
          >
            <Plus size={12} />
          </button>
        </div>
      </div>
      <div className="piano-body">
        <canvas
          ref={canvas}
          aria-label="실제 음원에서 분석한 음높이 타임라인"
          role="img"
        />
        {player.analyzing && (
          <div className="analysis-overlay">
            <LoaderCircle className="spin" size={16} />
            <span>
              음높이 분석 중{" "}
              {player.progress > 0
                ? `${Math.round(player.progress * 100)}%`
                : ""}
            </span>
          </div>
        )}
        {!player.analyzing && !player.analysis && (
          <div className="analysis-overlay">
            분석 데이터를 사용할 수 없습니다
          </div>
        )}
      </div>
    </section>
  );
}
