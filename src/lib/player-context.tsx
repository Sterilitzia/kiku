"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { Song } from "./types";

export type LoopMode = "off" | "all" | "one";

type Ctx = {
  current: Song | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  queue: Song[];
  loopMode: LoopMode;
  shuffle: boolean;
  play: (song: Song, queue?: Song[]) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
  setVol: (v: number) => void;
  cycleLoop: () => void;
  toggleShuffle: () => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  analyserRef: React.RefObject<AnalyserNode | null>;
};

const PlayerCtx = createContext<Ctx | null>(null);

export function usePlayer() {
  const ctx = useContext(PlayerCtx);
  if (!ctx) throw new Error("usePlayer must be inside PlayerProvider");
  return ctx;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const corsDisabledRef = useRef(false);

  const [current, setCurrent] = useState<Song | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [isPlaying, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [loopMode, setLoopMode] = useState<LoopMode>("off");
  const [shuffle, setShuffle] = useState(false);

  // Hydrate persisted prefs
  useEffect(() => {
    try {
      const l = localStorage.getItem("kiku-loop");
      if (l === "off" || l === "all" || l === "one") setLoopMode(l);
      const s = localStorage.getItem("kiku-shuffle");
      if (s === "1") setShuffle(true);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("kiku-loop", loopMode);
    } catch {}
  }, [loopMode]);
  useEffect(() => {
    try {
      localStorage.setItem("kiku-shuffle", shuffle ? "1" : "0");
    } catch {}
  }, [shuffle]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // audio.loop attribute drives "one" mode; HTML5 handles seamless re-play
  // without firing 'ended' so onEnded only runs in off/all modes.
  useEffect(() => {
    if (audioRef.current) audioRef.current.loop = loopMode === "one";
  }, [loopMode]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.crossOrigin = "anonymous";
  }, []);

  const setupAnalyser = useCallback(() => {
    if (audioCtxRef.current || corsDisabledRef.current) return;
    const el = audioRef.current;
    if (!el) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const src = ctx.createMediaElementSource(el);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.75;
      src.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    } catch (e) {
      console.warn("[kiku] AudioContext setup failed:", e);
    }
  }, []);

  const play = useCallback(
    (song: Song, q?: Song[]) => {
      setCurrent(song);
      if (q) setQueue(q);
      setPlaying(true);
      queueMicrotask(() => {
        const el = audioRef.current;
        if (!el) return;
        setupAnalyser();
        if (audioCtxRef.current?.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
        el.src = `/api/stream/${song.id}`;
        el.play().catch(() => setPlaying(false));
      });
    },
    [setupAnalyser]
  );

  const toggle = useCallback(() => {
    const el = audioRef.current;
    if (!el || !current) return;
    setupAnalyser();
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  }, [current, setupAnalyser]);

  const next = useCallback(() => {
    if (!current || queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      const others = queue.filter((s) => s.id !== current.id);
      const pick = others[Math.floor(Math.random() * others.length)];
      if (pick) play(pick, queue);
      return;
    }
    const i = queue.findIndex((s) => s.id === current.id);
    let n: Song | undefined = queue[i + 1];
    if (!n && loopMode === "all") n = queue[0];
    if (n) play(n, queue);
  }, [current, queue, shuffle, loopMode, play]);

  const prev = useCallback(() => {
    if (!current || queue.length === 0) return;
    if (shuffle && queue.length > 1) {
      const others = queue.filter((s) => s.id !== current.id);
      const pick = others[Math.floor(Math.random() * others.length)];
      if (pick) play(pick, queue);
      return;
    }
    const i = queue.findIndex((s) => s.id === current.id);
    let p: Song | undefined = queue[i - 1];
    if (!p && loopMode === "all") p = queue[queue.length - 1];
    if (p) play(p, queue);
  }, [current, queue, shuffle, loopMode, play]);

  const seek = useCallback((t: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = t;
    setCurrentTime(t);
  }, []);

  const cycleLoop = useCallback(() => {
    setLoopMode((m) => (m === "off" ? "all" : m === "all" ? "one" : "off"));
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);

  const onAudioError = useCallback(() => {
    const el = audioRef.current;
    if (!el || corsDisabledRef.current) return;
    if (el.crossOrigin === "anonymous") {
      corsDisabledRef.current = true;
      el.crossOrigin = null;
      console.warn(
        "[kiku] audio CORS failed. Falling back to synthetic visualizer. " +
          "Set CORS on the R2 bucket in the Cloudflare dashboard to enable real-audio analysis."
      );
      if (current) {
        el.src = `/api/stream/${current.id}`;
        el.play().catch(() => setPlaying(false));
      }
    }
  }, [current]);

  return (
    <PlayerCtx.Provider
      value={{
        current,
        isPlaying,
        currentTime,
        duration,
        volume,
        queue,
        loopMode,
        shuffle,
        play,
        toggle,
        next,
        prev,
        seek,
        setVol: setVolume,
        cycleLoop,
        toggleShuffle,
        audioRef,
        analyserRef,
      }}
    >
      {children}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => next()}
        onError={onAudioError}
        className="hidden"
      />
    </PlayerCtx.Provider>
  );
}
