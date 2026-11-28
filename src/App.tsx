import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat2,
  SkipBack,
  RotateCcw,
  RotateCw,
  Upload,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  X,
  ArrowUpRight,
  Music2,
  Check,
  RotateCcw as Reset,
} from "lucide-react";
import { useAudio } from "./audio/useAudio.ts";
import {
  PixelField,
  SignalMonitor,
  Spectrum,
  Waveform,
  type VisualMode,
} from "./components/VisualCanvas.tsx";
import PianoRoll from "./components/PianoRoll.tsx";

function formatTime(time: number) {
  const seconds = Number.isFinite(time) ? Math.floor(time) : 0;
  return `${Math.floor(seconds / 60)}:${`${seconds % 60}`.padStart(2, "0")}`;
}
function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span
      className={`brand-mark ${small ? "small-mark" : ""}`}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export default function App() {
  const player = useAudio(),
    fileInput = useRef<HTMLInputElement>(null),
    settingsButton = useRef<HTMLButtonElement>(null),
    settingsPanel = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<VisualMode>("orbit"),
    [intensity, setIntensity] = useState(1),
    [settings, setSettings] = useState(false),
    [fullscreen, setFullscreen] = useState(false);
  const [systemReduced, setSystemReduced] = useState(
      () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [still, setStill] = useState(false),
    [showHelp, setShowHelp] = useState(false);
  const reducedMotion = systemReduced || still;
  const visualRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setSystemReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  useEffect(() => {
    const changed = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const element = event.target as HTMLElement;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName) ||
        element.isContentEditable
      )
        return;
      if (event.code === "Space") {
        if (element.closest("button, a")) return;
        event.preventDefault();
        void player.togglePlay();
      }
      if (event.code === "ArrowRight") {
        event.preventDefault();
        player.seek((player.audioRef.current?.currentTime || 0) + 10);
      }
      if (event.code === "ArrowLeft") {
        event.preventDefault();
        player.seek((player.audioRef.current?.currentTime || 0) - 10);
      }
      if (event.key.toLowerCase() === "m") player.toggleMute();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [player.togglePlay, player.seek, player.toggleMute, player.audioRef]);
  useEffect(() => {
    if (!settings) return;
    const close = (event: PointerEvent) => {
      if (
        !settingsPanel.current?.contains(event.target as Node) &&
        !settingsButton.current?.contains(event.target as Node)
      )
        setSettings(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSettings(false);
        settingsButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [settings]);
  useEffect(() => {
    let raf = 0,
      previous = 0;
    const update = (now: number) => {
      raf = requestAnimationFrame(update);
      if (now - previous < 90) return;
      previous = now;
      const a = player.live.current,
        element = visualRef.current;
      if (element) {
        element.style.setProperty("--energy", `${a.energy}`);
        element.style.setProperty(
          "--scan-position",
          `${((player.audioRef.current?.currentTime || 0) * 7) % 100}%`,
        );
        element.style.setProperty("--peak-hz", `"${Math.round(a.peakHz)} Hz"`);
      }
    };
    update(0);
    return () => cancelAnimationFrame(raf);
  }, [player.live, player.audioRef]);
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen();
      else
        player.setError(
          "이 브라우저에서는 전체 화면 기능을 지원하지 않습니다.",
        );
    } catch {
      player.setError(
        "전체 화면을 열지 못했습니다. 브라우저 창을 확대해 주세요.",
      );
    }
  };
  const duration = player.duration || player.analysis?.duration || 0;
  return (
    <div
      className={`app-shell ${reducedMotion ? "reduced-motion" : ""}`}
      ref={visualRef}
    >
      <audio
        ref={player.audioRef}
        src={player.track.src}
        preload="auto"
        aria-hidden="true"
      />
      <input
        type="file"
        className="visually-hidden"
        ref={fileInput}
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
        aria-label="음악 파일 선택"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void player.importAudio(file);
          event.target.value = "";
        }}
      />
      <header className="site-header">
        <a className="brand" href="#main" aria-label="ORBIT 메인 화면">
          <BrandMark />
          <span className="brand-word">
            ORBIT<span className="brand-period">®</span>
          </span>
          <span className="brand-caption">소리의 궤적</span>
        </a>
        <div className="header-actions">
          <span className="session-status">
            <i className={player.playing ? "playing" : ""} />
            {player.playing ? "SESSION LIVE" : "READY TO LISTEN"}
          </span>
          <span className="header-divider" />
          <button
            className="import-button"
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={14} />
            <span>음악 불러오기</span>
          </button>
          <div className="settings-anchor">
            <button
              ref={settingsButton}
              className={`icon-button settings-button ${settings ? "active" : ""}`}
              aria-label="시각화 설정"
              aria-expanded={settings}
              aria-controls="visual-settings"
              onClick={() => setSettings(!settings)}
            >
              <SlidersHorizontal size={17} />
            </button>
            {settings && (
              <div
                id="visual-settings"
                className="settings-popover"
                ref={settingsPanel}
              >
                <div className="popover-title">
                  <strong>시각화 설정</strong>
                  <button
                    className="icon-button small"
                    aria-label="설정 닫기"
                    onClick={() => {
                      setSettings(false);
                      settingsButton.current?.focus();
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
                <label htmlFor="intensity">
                  반응 강도 <span>{Math.round(intensity * 100)}%</span>
                </label>
                <input
                  id="intensity"
                  type="range"
                  min="0.3"
                  max="2"
                  step="0.1"
                  value={intensity}
                  onChange={(e) => setIntensity(Number(e.target.value))}
                />
                <button
                  className="check-option"
                  aria-pressed={still}
                  onClick={() => setStill(!still)}
                >
                  <span className={still ? "checked" : ""}>
                    {still && <Check size={11} />}
                  </span>
                  픽셀 움직임 줄이기
                </button>
                <p>음원은 브라우저 안에서만 처리됩니다.</p>
                {player.track.imported && (
                  <button
                    className="restore-button"
                    onClick={() => {
                      player.restoreDefault();
                      setSettings(false);
                    }}
                  >
                    <Reset size={13} />
                    기본 음원으로 돌아가기
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <main id="main">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow">AN AUDIO / VISUAL EXPLORATION</span>
            <h1>
              소리가 남긴 모양<span>.</span>
            </h1>
          </div>
          <div className="workspace-meta">
            <span>NOW IN ORBIT</span>
            <div>
              <span className="track-dot" />
              {player.track.artist}
              <span className="meta-slash">/</span>
              {player.track.title}
            </div>
          </div>
        </div>
        <div className="visual-stage">
          <section className="pixel-panel" aria-labelledby="field-title">
            <div className="stage-topline">
              <div className="panel-label">
                <span className="tiny-square" />
                <h2 id="field-title">GENERATIVE FIELD</h2>
              </div>
              <span className="stage-index">01 — {mode.toUpperCase()}</span>
            </div>
            <div className="field-content">
              <PixelField
                player={player}
                mode={mode}
                intensity={intensity}
                reducedMotion={reducedMotion}
              />
              <span className="field-coordinate top-left">Y +01.00</span>
              <span className="field-coordinate bottom-left">X −01.00</span>
              <div className="field-signature">
                <BrandMark small />
                <span>音のかたち</span>
              </div>
              <div className="master-strip">
                <div className="master-top">
                  <span>OUT</span>
                  <span className="strip-light" />
                </div>
                <div className="master-level">
                  <span />
                </div>
                <span className="master-word">MASTER</span>
                <div className="master-bars">
                  {Array.from({ length: 10 }, (_, i) => (
                    <i key={i} style={{ "--bar": i } as React.CSSProperties} />
                  ))}
                </div>
              </div>
            </div>
            <div className="stage-bottomline">
              <span>
                <i
                  className={player.playing ? "status-dot on" : "status-dot"}
                />
                {player.playing ? "AUDIO REACTIVE" : "AWAITING PLAYBACK"}
              </span>
              <span>
                {player.audioFormat.sampleRate
                  ? (player.audioFormat.sampleRate / 1000).toFixed(1)
                  : "—"}{" "}
                <span className="muted">kHz</span>{" "}
                <span className="tiny-separator">/</span>{" "}
                {player.audioFormat.channels === 1
                  ? "MONO"
                  : player.audioFormat.channels === 2
                    ? "STEREO"
                    : player.audioFormat.channels
                      ? `${player.audioFormat.channels} CH`
                      : "—"}
              </span>
            </div>
          </section>
          <section
            className={`art-panel ${player.playing && !reducedMotion ? "art-playing" : ""}`}
            aria-label="음악에 반응하는 흑백 일러스트"
          >
            <img
              src={`${import.meta.env.BASE_URL}images/portrait.png`}
              alt="빛을 올려다보는 인물의 오리지널 흑백 만화 일러스트"
            />
            <div className="art-halftone" />
            <div className="art-scanlines" />
            {!reducedMotion && (
              <>
                <div className="scan-band band-one" />
                <div className="scan-band band-two" />
              </>
            )}
            <div className="art-caption">
              <span>HAKUJITSU</span>
              <span>白日</span>
            </div>
            <div className="art-footer">
              <span>LIGHT / AFTER SOUND</span>
              <ArrowUpRight size={11} />
            </div>
          </section>
        </div>
        <div className="mode-toolbar">
          <div className="mode-switch" role="group" aria-label="픽셀 패턴 선택">
            {(
              [
                { id: "orbit", name: "Orbit" },
                { id: "wave", name: "Wave" },
                { id: "bloom", name: "Bloom" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                aria-pressed={mode === item.id}
                className={mode === item.id ? "selected" : ""}
                onClick={() => setMode(item.id)}
              >
                <span className={`mode-glyph ${item.id}`} aria-hidden="true" />
                {item.name}
              </button>
            ))}
          </div>
          <span className="toolbar-note">
            {player.playing
              ? "지금 흐르는 소리를 그리고 있어요"
              : "재생을 누르면, 소리가 모양이 됩니다"}
          </span>
          <button
            className="icon-button fullscreen-button"
            aria-label={fullscreen ? "전체 화면 닫기" : "전체 화면"}
            onClick={() => void toggleFullscreen()}
          >
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
        <div className="analysis-grid">
          <PianoRoll player={player} reducedMotion={reducedMotion} />
          <section
            className="panel signal-panel"
            aria-labelledby="signal-title"
          >
            <div className="panel-heading">
              <div className="panel-label">
                <span className="tiny-square" />
                <h2 id="signal-title">SIGNAL MATRIX</h2>
              </div>
              <span className="panel-counter">L / M / H</span>
            </div>
            <SignalMonitor player={player} reducedMotion={reducedMotion} />
            <div className="monitor-footer">
              <span className="monitor-led" />
              <span>{player.playing ? "신호 분석 중" : "재생 대기"}</span>
              <span className="monitor-end">16 NODES</span>
            </div>
          </section>
          <section
            className="panel spectrum-panel"
            aria-labelledby="spectrum-title"
          >
            <div className="panel-heading">
              <div className="panel-label">
                <span className="tiny-square" />
                <h2 id="spectrum-title">FREQUENCY SPECTRUM</h2>
              </div>
              <span className="peak-frequency" />
            </div>
            <Spectrum player={player} reducedMotion={reducedMotion} />
            <div className="monitor-footer">
              <span>주파수 분포</span>
              <span className="monitor-end">20 Hz — 20 kHz</span>
            </div>
          </section>
        </div>
        <section className="transport" aria-label="음악 플레이어">
          <div className="track-information">
            <div className={`track-art ${player.playing ? "active" : ""}`}>
              <span>
                白<br />日
              </span>
              <i />
            </div>
            <div className="track-copy">
              <div className="track-name">
                {player.track.title}
                <span>{player.track.subtitle}</span>
              </div>
              <span className="artist-name">{player.track.artist}</span>
            </div>
          </div>
          <div className="transport-center">
            <div className="playback-buttons">
              <button
                className="icon-button repeat-button"
                aria-label="반복 재생"
                aria-pressed={player.repeat}
                onClick={player.toggleRepeat}
              >
                <Repeat2 size={17} />
                {player.repeat && <span className="repeat-dot" />}
              </button>
              <button
                className="icon-button"
                aria-label="처음부터 재생"
                onClick={() => player.seek(0)}
              >
                <SkipBack size={17} />
              </button>
              <button
                className="icon-button jump-button"
                aria-label="10초 뒤로"
                onClick={() => player.seek(player.currentTime - 10)}
              >
                <RotateCcw size={20} />
                <span>10</span>
              </button>
              <button
                className="play-button"
                aria-label={player.playing ? "일시 정지" : "재생"}
                onClick={() => void player.togglePlay()}
              >
                {player.playing ? (
                  <Pause size={19} fill="currentColor" />
                ) : (
                  <Play size={19} fill="currentColor" />
                )}
              </button>
              <button
                className="icon-button jump-button"
                aria-label="10초 앞으로"
                onClick={() => player.seek(player.currentTime + 10)}
              >
                <RotateCw size={20} />
                <span>10</span>
              </button>
              <div className="playback-spacer" />
              <button
                className="icon-button info-button"
                aria-label="키보드 단축키"
                aria-expanded={showHelp}
                onClick={() => setShowHelp(!showHelp)}
              >
                <span className="keyboard-symbol">⌘</span>
              </button>
            </div>
            <div className="seek-row">
              <time>{formatTime(player.currentTime)}</time>
              <div className="seek-control">
                <Waveform player={player} />
                <input
                  aria-label="재생 위치"
                  type="range"
                  min="0"
                  max={duration || 1}
                  step="0.1"
                  value={Math.min(player.currentTime, duration)}
                  disabled={!duration}
                  onChange={(event) => player.seek(Number(event.target.value))}
                />
              </div>
              <time>{formatTime(duration)}</time>
            </div>
          </div>
          <div className="volume-control">
            <button
              className="icon-button"
              aria-label={player.volume > 0 ? "음소거" : "음소거 해제"}
              onClick={player.toggleMute}
            >
              {player.volume > 0 ? (
                <Volume2 size={17} />
              ) : (
                <VolumeX size={17} />
              )}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={player.volume}
              aria-label="음량"
              onChange={(event) => player.setVolume(Number(event.target.value))}
              style={
                { "--volume": `${player.volume * 100}%` } as React.CSSProperties
              }
            />
            <span>{Math.round(player.volume * 100)}</span>
          </div>
        </section>
        {showHelp && (
          <div className="shortcut-help" role="status">
            <span>
              <kbd>Space</kbd> 재생·정지
            </span>
            <span>
              <kbd>←</kbd>
              <kbd>→</kbd> 10초 이동
            </span>
            <span>
              <kbd>M</kbd> 음소거
            </span>
            <button
              className="icon-button small"
              aria-label="단축키 안내 닫기"
              onClick={() => setShowHelp(false)}
            >
              <X size={12} />
            </button>
          </div>
        )}
        {player.error && (
          <div className="error-notice" role="alert">
            <Music2 size={16} />
            <span>{player.error}</span>
            <button
              className="icon-button small"
              aria-label="알림 닫기"
              onClick={() => player.setError("")}
            >
              <X size={14} />
            </button>
          </div>
        )}
      </main>
      <footer className="site-footer">
        <span>
          ORBIT <span className="footer-slash">/</span> A SPACE FOR SOUND
        </span>
        <span className="footer-center">헤드폰과 함께, 조금 더 가까이.</span>
        <span>DESIGNED TO FEEL.</span>
      </footer>
    </div>
  );
}
