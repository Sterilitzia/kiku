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
};

const PlayerCtx = createContext<Ctx | null>(null);

export function usePlayer() {
  const ctx = useContext(PlayerCtx);
  if (!ctx) throw new Error("usePlayer must be inside PlayerProvider");
  return ctx;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [current, setCurrent] = useState<Song | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [isPlaying, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const play = useCallback((song: Song, q?: Song[]) => {
    setCurrent(song);
    if (q) setQueue(q);
    setPlaying(true);
    queueMicrotask(() => {
      const el = audioRef.current;
      if (!el) return;
      el.src = `/api/stream/${song.id}`;
      el.play().catch(() => setPlaying(false));
    });
  }, []);

  const toggle = useCallback(() => {
    const el = audioRef.current;
    if (!el || !current) return;
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  }, [current]);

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
        className="hidden"
      />
    </PlayerCtx.Provider>
  );
}
