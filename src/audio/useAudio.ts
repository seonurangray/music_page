import { useCallback, useEffect, useRef, useState } from "react";
import { clampTime, resampleMono, type TrackAnalysis } from "./signal.ts";

export interface LiveAudio {
  frequencies: Uint8Array;
  energy: number;
  bass: number;
  mid: number;
  treble: number;
  peakHz: number;
  sampleRate: number;
  fftSize: number;
  minDecibels: number;
  maxDecibels: number;
}
const defaultTrack = {
  title: "白日",
  subtitle: "백일",
  artist: "King Gnu",
  src: `${import.meta.env.BASE_URL}audio/king-gnu-hakujitsu.mp3`,
  imported: false,
};

export function useAudio() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const graph = useRef<{
    context: AudioContext;
    source: MediaElementAudioSourceNode;
    analyser: AnalyserNode;
  } | null>(null);
  const live = useRef<LiveAudio>({
    frequencies: new Uint8Array(1024),
    energy: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    peakHz: 0,
    sampleRate: 44100,
    fftSize: 2048,
    minDecibels: -100,
    maxDecibels: -30,
  });
  const [track, setTrack] = useState(defaultTrack);
  const [playing, setPlaying] = useState(false),
    [duration, setDuration] = useState(0),
    [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolumeState] = useState(0.7),
    [repeat, setRepeat] = useState(false);
  const [analysis, setAnalysis] = useState<TrackAnalysis | null>(null),
    [analyzing, setAnalyzing] = useState(true),
    [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [audioFormat, setAudioFormat] = useState({
    sampleRate: 44100,
    channels: 2,
  });
  const pendingSeek = useRef<number | null>(null);
  const objectUrl = useRef<string | null>(null),
    worker = useRef<Worker | null>(null),
    generation = useRef(0),
    previousVolume = useRef(0.7);

  const loadDefaultAnalysis = useCallback(
    async (expectedGeneration: number, signal?: AbortSignal) => {
      try {
        const result = await fetch(`${import.meta.env.BASE_URL}audio/hakujitsu-analysis.json`, {
          signal,
        });
        if (!result.ok) throw new Error();
        const data: TrackAnalysis = await result.json();
        if (!data.notes || !data.waveform || !Number.isFinite(data.duration))
          throw new Error();
        if (generation.current === expectedGeneration) {
          setAnalysis(data);
          setAnalyzing(false);
        }
      } catch (err) {
        if (
          (err as Error).name !== "AbortError" &&
          generation.current === expectedGeneration
        ) {
          setAnalyzing(false);
          setError("분석 데이터를 읽지 못했습니다. 음악은 재생할 수 있습니다.");
        }
      }
    },
    [],
  );

  useEffect(() => {
    const audio = audioRef.current!;
    const controller = new AbortController();
    void loadDefaultAnalysis(generation.current, controller.signal);
    const time = () => setCurrentTime(pendingSeek.current ?? audio.currentTime);
    const metadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      if (audio.readyState >= 1 && pendingSeek.current !== null) {
        audio.currentTime = clampTime(pendingSeek.current, audio.duration);
        pendingSeek.current = null;
        setCurrentTime(audio.currentTime);
      }
    };
    const play = () => setPlaying(true),
      pause = () => setPlaying(false);
    const onError = () =>
      setError(
        "음원을 재생할 수 없습니다. MP3, WAV 또는 M4A 파일을 다시 불러와 주세요.",
      );
    audio.addEventListener("timeupdate", time);
    audio.addEventListener("loadedmetadata", metadata);
    audio.addEventListener("durationchange", metadata);
    audio.addEventListener("play", play);
    audio.addEventListener("pause", pause);
    audio.addEventListener("ended", pause);
    audio.addEventListener("error", onError);
    audio.volume = 0.7;
    let animation = 0;
    const tick = () => {
      const g = graph.current,
        values = live.current;
      if (g && !audio.paused) {
        g.analyser.getByteFrequencyData(
          values.frequencies as Uint8Array<ArrayBuffer>,
        );
        const avg = (from: number, to: number) => {
          let sum = 0;
          for (let i = from; i < to; i++) sum += values.frequencies[i];
          return sum / (to - from) / 255;
        };
        values.bass = avg(2, 12);
        values.mid = avg(12, 100);
        values.treble = avg(100, 400);
        values.energy =
          values.bass * 0.4 + values.mid * 0.45 + values.treble * 0.15;
        let peak = 1;
        for (let i = 2; i < 160; i++)
          if (values.frequencies[i] > values.frequencies[peak]) peak = i;
        values.peakHz = (peak * g.context.sampleRate) / g.analyser.fftSize;
      } else {
        values.energy *= 0.9;
        values.bass *= 0.9;
        values.mid *= 0.9;
        values.treble *= 0.9;
        for (let i = 0; i < values.frequencies.length; i++)
          values.frequencies[i] *= 0.9;
      }
      animation = requestAnimationFrame(tick);
    };
    tick();
    const clock = window.setInterval(time, 100);
    return () => {
      controller.abort();
      cancelAnimationFrame(animation);
      clearInterval(clock);
      audio.pause();
      audio.removeEventListener("timeupdate", time);
      audio.removeEventListener("loadedmetadata", metadata);
      audio.removeEventListener("durationchange", metadata);
      audio.removeEventListener("play", play);
      audio.removeEventListener("pause", pause);
      audio.removeEventListener("ended", pause);
      audio.removeEventListener("error", onError);
      worker.current?.terminate();
      generation.current++;
      graph.current?.source.disconnect();
      graph.current?.analyser.disconnect();
      void graph.current?.context.close();
      graph.current = null;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, [loadDefaultAnalysis]);

  const ensureGraph = useCallback(async () => {
    if (!graph.current) {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.82;
      const source = context.createMediaElementSource(audioRef.current!);
      source.connect(analyser);
      analyser.connect(context.destination);
      graph.current = { context, analyser, source };
      Object.assign(live.current, {
        sampleRate: context.sampleRate,
        fftSize: analyser.fftSize,
        minDecibels: analyser.minDecibels,
        maxDecibels: analyser.maxDecibels,
      });
    }
    if (graph.current.context.state === "suspended")
      await graph.current.context.resume();
    return graph.current.context;
  }, []);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      setError("");
      await ensureGraph();
      if (audio.ended) audio.currentTime = 0;
      await audio.play();
    } catch {
      setError(
        "재생을 시작하지 못했습니다. 음원을 다시 불러오거나 재생 버튼을 눌러 주세요.",
      );
    }
  }, [ensureGraph]);
  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.readyState < 1) {
      pendingSeek.current = Number.isFinite(time) ? Math.max(0, time) : 0;
      setCurrentTime(pendingSeek.current);
    } else {
      audio.currentTime = clampTime(time, audio.duration);
      pendingSeek.current = null;
      setCurrentTime(audio.currentTime);
    }
  }, []);
  const setVolume = useCallback((value: number) => {
    const v = Math.min(1, Math.max(0, value));
    if (audioRef.current) audioRef.current.volume = v;
    setVolumeState(v);
    if (v > 0) previousVolume.current = v;
  }, []);
  const toggleMute = useCallback(
    () => setVolume(volume > 0 ? 0 : previousVolume.current || 0.7),
    [volume, setVolume],
  );
  const toggleRepeat = useCallback(
    () =>
      setRepeat((value) => {
        if (audioRef.current) audioRef.current.loop = !value;
        return !value;
      }),
    [],
  );

  const importAudio = useCallback(
    async (file: File) => {
      if (
        !/\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i.test(file.name) &&
        !file.type.startsWith("audio/")
      ) {
        setError("오디오 파일을 선택해 주세요. MP3, WAV, M4A 등을 지원합니다.");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        setError("100MB 이하의 오디오 파일을 선택해 주세요.");
        return;
      }
      const id = ++generation.current;
      pendingSeek.current = null;
      worker.current?.terminate();
      worker.current = null;
      const audio = audioRef.current!;
      audio.pause();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      const src = URL.createObjectURL(file);
      objectUrl.current = src;
      setTrack({
        title: file.name.replace(/\.[^.]+$/, ""),
        subtitle: "내 음악",
        artist: "Local audio",
        src,
        imported: true,
      });
      setAudioFormat({ sampleRate: 0, channels: 0 });
      audio.src = src;
      audio.load();
      setCurrentTime(0);
      setDuration(0);
      setAnalysis(null);
      setAnalyzing(true);
      setProgress(0);
      setError("");
      try {
        const context = await ensureGraph();
        const buffer = await context.decodeAudioData(await file.arrayBuffer());
        if (id !== generation.current) return;
        setAudioFormat({
          sampleRate: buffer.sampleRate,
          channels: buffer.numberOfChannels,
        });
        const channels = Array.from(
          { length: buffer.numberOfChannels },
          (_, i) => buffer.getChannelData(i),
        );
        const samples = resampleMono(channels, buffer.sampleRate);
        const analysisWorker = new Worker(
          new URL("./analysis.worker.ts", import.meta.url),
          { type: "module" },
        );
        worker.current = analysisWorker;
        analysisWorker.onmessage = (
          event: MessageEvent<{
            progress?: number;
            analysis?: TrackAnalysis;
            error?: string;
          }>,
        ) => {
          if (id !== generation.current) return;
          if (event.data.progress !== undefined)
            setProgress(event.data.progress);
          if (event.data.analysis) {
            setAnalysis(event.data.analysis);
            setAnalyzing(false);
            analysisWorker.terminate();
            worker.current = null;
          }
          if (event.data.error) {
            setError(event.data.error);
            setAnalyzing(false);
            analysisWorker.terminate();
            worker.current = null;
          }
        };
        analysisWorker.onerror = () => {
          if (id === generation.current) {
            setAnalyzing(false);
            setError(
              "음높이 분석에 실패했습니다. 음악은 계속 재생할 수 있습니다.",
            );
          }
          analysisWorker.terminate();
        };
        analysisWorker.postMessage({ samples }, [samples.buffer]);
      } catch {
        if (id === generation.current) {
          setAnalyzing(false);
          setError(
            "음원을 분석할 수 없습니다. 다른 오디오 파일을 선택해 주세요.",
          );
        }
      }
    },
    [ensureGraph],
  );

  const restoreDefault = useCallback(() => {
    const id = ++generation.current;
    pendingSeek.current = null;
    worker.current?.terminate();
    worker.current = null;
    audioRef.current?.pause();
    if (objectUrl.current) {
      URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    }
    setTrack(defaultTrack);
    setAudioFormat({ sampleRate: 44100, channels: 2 });
    const audio = audioRef.current!;
    audio.src = defaultTrack.src;
    audio.load();
    setAnalysis(null);
    setAnalyzing(true);
    setCurrentTime(0);
    setDuration(0);
    setError("");
    void loadDefaultAnalysis(id);
  }, [loadDefaultAnalysis]);

  return {
    audioRef,
    live,
    track,
    playing,
    duration,
    currentTime,
    volume,
    repeat,
    analysis,
    analyzing,
    progress,
    error,
    audioFormat,
    setError,
    togglePlay,
    seek,
    setVolume,
    toggleMute,
    toggleRepeat,
    importAudio,
    restoreDefault,
  };
}
export type AudioPlayer = ReturnType<typeof useAudio>;
