"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Song } from "./types";
import { usePersistedState } from "./persisted-state";

type LoopMode = "off" | "all" | "one";

export const EQ_BANDS = [
  { freq: 60, q: 1.0, label: "60" },
  { freq: 250, q: 1.0, label: "250" },
  { freq: 1000, q: 1.0, label: "1k" },
  { freq: 4000, q: 1.0, label: "4k" },
  { freq: 12000, q: 1.0, label: "12k" },
] as const;

const FLAT_GAINS = EQ_BANDS.map(() => 0);

type EqState = { gains: number[]; enabled: boolean };

function decodeEq(raw: string | null): EqState {
  const state: EqState = { gains: [...FLAT_GAINS], enabled: true };
  if (!raw) return state;
  try {
    const parsed = JSON.parse(raw) as { gains?: unknown; enabled?: unknown };
    if (
      Array.isArray(parsed.gains) &&
      parsed.gains.length === EQ_BANDS.length &&
      parsed.gains.every((g) => typeof g === "number")
    ) {
      state.gains = parsed.gains;
    }
    if (typeof parsed.enabled === "boolean") state.enabled = parsed.enabled;
  } catch {}
  return state;
}
const encodeEq = (eq: EqState) => JSON.stringify(eq);

const decodeLoop = (raw: string | null): LoopMode =>
  raw === "all" || raw === "one" ? raw : "off";

const decodeShuffle = (raw: string | null) => raw === "1";
const encodeShuffle = (s: boolean) => (s ? "1" : "0");

type Ctx = {
  current: Song | null;
  isPlaying: boolean;
  duration: number;
  volume: number;
  queue: Song[];
  loopMode: LoopMode;
  shuffle: boolean;
  loadError: string | null;
  play: (song: Song, queue?: Song[]) => void;
  retry: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
  setVol: (v: number) => void;
  cycleLoop: () => void;
  toggleShuffle: () => void;
  addToQueue: (song: Song) => void;
  playNext: (song: Song) => void;
  removeFromQueue: (songId: string) => void;
  clearQueue: () => void;
  bandGains: number[];
  eqEnabled: boolean;
  setBandGain: (index: number, gain: number) => void;
  toggleEQ: () => void;
  resetEQ: () => void;
  analyserRef: React.RefObject<AnalyserNode | null>;
};

const PlayerCtx = createContext<Ctx | null>(null);

// Playback position changes several times a second, so it lives in its own
// context: only components that show it re-render on every tick.
const PlaybackTimeCtx = createContext(0);

export function usePlaybackTime() {
  return useContext(PlaybackTimeCtx);
}

export function usePlayer() {
  const ctx = useContext(PlayerCtx);
  if (!ctx) throw new Error("usePlayer must be inside PlayerProvider");
  return ctx;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const corsDisabledRef = useRef(false);

  const [eq, setEq] = usePersistedState("kiku-eq", decodeEq, encodeEq);
  const { gains: bandGains, enabled: eqEnabled } = eq;
  // Stable refs so setupAnalyser can read latest values without re-binding.
  const bandGainsRef = useRef(bandGains);
  const eqEnabledRef = useRef(eqEnabled);
  useEffect(() => {
    bandGainsRef.current = bandGains;
  }, [bandGains]);
  useEffect(() => {
    eqEnabledRef.current = eqEnabled;
  }, [eqEnabled]);

  useEffect(() => {
    const filters = filtersRef.current;
    if (filters.length === 0) return;
    const ctx = audioCtxRef.current;
    const now = ctx?.currentTime ?? 0;
    filters.forEach((f, i) => {
      f.gain.setValueAtTime(eqEnabled ? bandGains[i] : 0, now);
    });
  }, [bandGains, eqEnabled]);

  const [current, setCurrent] = useState<Song | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [isPlaying, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [loopMode, setLoopMode] = usePersistedState(
    "kiku-loop",
    decodeLoop,
    String
  );
  const [shuffle, setShuffle] = usePersistedState(
    "kiku-shuffle",
    decodeShuffle,
    encodeShuffle
  );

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

      const filters = EQ_BANDS.map(({ freq, q }, i) => {
        const f = ctx.createBiquadFilter();
        f.type = "peaking";
        f.frequency.value = freq;
        f.Q.value = q;
        f.gain.value = eqEnabledRef.current ? bandGainsRef.current[i] : 0;
        return f;
      });

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.75;

      // Chain: src → filter[0] → filter[1] → ... → analyser → destination
      let prev: AudioNode = src;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(analyser);
      analyser.connect(ctx.destination);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      filtersRef.current = filters;
    } catch (e) {
      console.warn("[kiku] AudioContext setup failed:", e);
    }
  }, []);

  const [loadError, setLoadError] = useState<string | null>(null);

  // Stall watchdog: armed whenever playback is requested, disarmed by
  // "playing" or "pause". If audio still hasn't started after 8s, surface an
  // error instead of sitting at 0:00 forever.
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disarmStallWatchdog = useCallback(() => {
    if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
    stallTimerRef.current = null;
  }, []);
  const armStallWatchdog = useCallback(() => {
    if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
    stallTimerRef.current = setTimeout(() => {
      const el = audioRef.current;
      if (el && !el.paused && el.readyState >= 3) return;
      setLoadError(
        "can't load audio — the network may be blocking it. check vpn/proxy, then retry."
      );
    }, 8000);
  }, []);

  const play = useCallback(
    (song: Song, q?: Song[]) => {
      setCurrent(song);
      if (q) setQueue(q);
      setLoadError(null);
      queueMicrotask(() => {
        const el = audioRef.current;
        if (!el) return;
        setupAnalyser();
        if (audioCtxRef.current?.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
        el.src = `/api/stream/${song.id}`;
        armStallWatchdog();
        el.play().catch(() => {});
      });
    },
    [setupAnalyser, armStallWatchdog]
  );

  const retry = useCallback(() => {
    const el = audioRef.current;
    if (!el || !current) return;
    setLoadError(null);
    // Cache-bust the redirect so a poisoned cached 302 can't repeat itself.
    el.src = `/api/stream/${current.id}?r=${Date.now()}`;
    el.load();
    armStallWatchdog();
    el.play().catch(() => {});
  }, [current, armStallWatchdog]);

  const toggle = useCallback(() => {
    const el = audioRef.current;
    if (!el || !current) return;
    setupAnalyser();
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (el.paused) {
      armStallWatchdog();
      el.play().catch(() => {});
    } else {
      disarmStallWatchdog();
      el.pause();
    }
  }, [current, setupAnalyser, armStallWatchdog, disarmStallWatchdog]);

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
  }, [setLoopMode]);

  const toggleShuffle = useCallback(
    () => setShuffle((s) => !s),
    [setShuffle]
  );

  const addToQueue = useCallback((song: Song) => {
    setQueue((prev) => {
      if (prev.some((s) => s.id === song.id)) return prev;
      return [...prev, song];
    });
  }, []);

  const playNext = useCallback(
    (song: Song) => {
      setQueue((prev) => {
        const filtered = prev.filter((s) => s.id !== song.id);
        const i = filtered.findIndex((s) => s.id === current?.id);
        if (i < 0) return [song, ...filtered];
        return [
          ...filtered.slice(0, i + 1),
          song,
          ...filtered.slice(i + 1),
        ];
      });
    },
    [current]
  );

  const removeFromQueue = useCallback((songId: string) => {
    setQueue((prev) => prev.filter((s) => s.id !== songId));
  }, []);

  const clearQueue = useCallback(() => {
    // Keep the currently-playing song in the queue (clearing it would
    // make next/prev no-op while audio is still playing).
    setQueue((prev) => {
      if (!current) return [];
      const cur = prev.find((s) => s.id === current.id);
      return cur ? [cur] : [];
    });
  }, [current]);

  const setBandGain = useCallback(
    (index: number, gain: number) => {
      setEq((prev) => {
        if (index < 0 || index >= prev.gains.length) return prev;
        const gains = prev.gains.slice();
        gains[index] = gain;
        return { ...prev, gains };
      });
    },
    [setEq]
  );

  const toggleEQ = useCallback(
    () => setEq((prev) => ({ ...prev, enabled: !prev.enabled })),
    [setEq]
  );
  const resetEQ = useCallback(
    () => setEq((prev) => ({ ...prev, gains: [...FLAT_GAINS] })),
    [setEq]
  );

  // Global keyboard shortcuts
  //   space         → play/pause (when not typing)
  //   ⌘/Ctrl + →    → next
  //   ⌘/Ctrl + ←    → previous
  //   Ctrl double-tap → shuffle
  useEffect(() => {
    function isTyping() {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return true;
      return el.isContentEditable;
    }

    let ctrlDownAt = 0;
    let otherKeyPressed = false;
    let lastCtrlTap = 0;
    const TAP_MAX_HOLD_MS = 350;
    const DOUBLE_TAP_WINDOW_MS = 400;

    function onKeyDown(e: KeyboardEvent) {
      if (isTyping()) return;

      // Track other-key-during-ctrl-hold for double-tap detection.
      if (e.key === "Control") {
        if (ctrlDownAt === 0) ctrlDownAt = performance.now();
      } else if (ctrlDownAt > 0 && e.key !== "Shift" && e.key !== "Alt" && e.key !== "Meta") {
        otherKeyPressed = true;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (current) toggle();
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "ArrowRight") {
        e.preventDefault();
        next();
        return;
      }
      if (mod && e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
        return;
      }
      // Volume — Ctrl + (+ or =) and Ctrl + (- or _). Ctrl-only (not Cmd) so
      // Cmd +/- stays free for browser zoom. 5% steps so it isn't jumpy.
      if (e.ctrlKey && !e.metaKey && (e.key === "+" || e.key === "=")) {
        e.preventDefault();
        setVolume((v) => Math.min(1, Math.round((v + 0.05) * 100) / 100));
        return;
      }
      if (e.ctrlKey && !e.metaKey && (e.key === "-" || e.key === "_")) {
        e.preventDefault();
        setVolume((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
        return;
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.key !== "Control") return;
      if (isTyping()) {
        ctrlDownAt = 0;
        otherKeyPressed = false;
        return;
      }
      const heldFor = performance.now() - ctrlDownAt;
      const wasTap =
        ctrlDownAt > 0 && !otherKeyPressed && heldFor < TAP_MAX_HOLD_MS;
      ctrlDownAt = 0;
      otherKeyPressed = false;
      if (!wasTap) {
        lastCtrlTap = 0;
        return;
      }
      const now = performance.now();
      if (now - lastCtrlTap < DOUBLE_TAP_WINDOW_MS) {
        toggleShuffle();
        lastCtrlTap = 0;
      } else {
        lastCtrlTap = now;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [toggle, next, prev, toggleShuffle, current]);

  const onAudioError = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    // First failure: retry once without CORS (drops analyser, keeps audio).
    if (!corsDisabledRef.current && el.crossOrigin === "anonymous") {
      corsDisabledRef.current = true;
      el.crossOrigin = null;
      console.warn(
        "[kiku] audio CORS failed. Falling back to synthetic visualizer. " +
          "Set CORS on the R2 bucket in the Cloudflare dashboard to enable real-audio analysis."
      );
      if (current) {
        el.src = `/api/stream/${current.id}`;
        armStallWatchdog();
        el.play().catch(() => {});
      }
      return;
    }
    // Second failure (CORS fallback also failed): tell the user.
    setLoadError(
      "audio failed to load — check your network/proxy, then hit retry."
    );
  }, [current, armStallWatchdog]);

  const value = useMemo<Ctx>(
    () => ({
      current,
      isPlaying,
      duration,
      volume,
      queue,
      loopMode,
      shuffle,
      loadError,
      play,
      retry,
      toggle,
      next,
      prev,
      seek,
      setVol: setVolume,
      cycleLoop,
      toggleShuffle,
      addToQueue,
      playNext,
      removeFromQueue,
      clearQueue,
      bandGains,
      eqEnabled,
      setBandGain,
      toggleEQ,
      resetEQ,
      analyserRef,
    }),
    [
      addToQueue,
      bandGains,
      clearQueue,
      current,
      cycleLoop,
      duration,
      eqEnabled,
      isPlaying,
      loadError,
      loopMode,
      next,
      play,
      playNext,
      prev,
      queue,
      removeFromQueue,
      resetEQ,
      retry,
      seek,
      setBandGain,
      setVolume,
      shuffle,
      toggle,
      toggleEQ,
      toggleShuffle,
      volume,
    ]
  );

  return (
    <PlayerCtx.Provider value={value}>
      <PlaybackTimeCtx.Provider value={currentTime}>
        {children}
      </PlaybackTimeCtx.Provider>
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          disarmStallWatchdog();
          setPlaying(false);
        }}
        onPlaying={() => {
          // Audio is audible: disarm the watchdog and clear any error.
          disarmStallWatchdog();
          setLoadError(null);
          setPlaying(true);
        }}
        onEnded={() => next()}
        onError={onAudioError}
        className="hidden"
      />
    </PlayerCtx.Provider>
  );
}
