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

type Ctx = {
  current: Song | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  queue: Song[];
  play: (song: Song, queue?: Song[]) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
  setVol: (v: number) => void;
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

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  // Try CORS mode so Web Audio can analyse the stream. If R2 CORS isn't set,
  // the audio element will fire `error` and we drop back to non-CORS mode
  // (synthetic visualizer continues to work).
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
    const i = queue.findIndex((s) => s.id === current.id);
    const n = queue[i + 1];
    if (n) play(n, queue);
  }, [current, queue, play]);

  const prev = useCallback(() => {
    if (!current || queue.length === 0) return;
    const i = queue.findIndex((s) => s.id === current.id);
    const p = queue[i - 1];
    if (p) play(p, queue);
  }, [current, queue, play]);

  const seek = useCallback((t: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = t;
    setCurrentTime(t);
  }, []);

  // If audio errors and crossOrigin is set, drop it and retry — covers the
  // case where R2 CORS hasn't been configured yet.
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
        play,
        toggle,
        next,
        prev,
        seek,
        setVol: setVolume,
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
