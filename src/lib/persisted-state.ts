"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// A tiny localStorage-backed store for UI preferences.
//
// Values are read through useSyncExternalStore so the server render (and the
// hydration pass) use defaults, and the stored value takes over right after
// hydration without a setState-in-effect round trip.
//
// Writes also land in an in-memory map, so preferences still work for the
// session when localStorage is unavailable (private mode, blocked storage).

const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  // Another tab changed a value: drop our cached copy so we read it fresh.
  const onStorage = (e: StorageEvent) => {
    if (e.key == null) memory.clear();
    else memory.delete(e.key);
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const serverSnapshot = () => null;

export function usePersistedState<T>(
  key: string,
  decode: (raw: string | null) => T,
  encode: (value: T) => string
): [T, (next: T | ((prev: T) => T)) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    serverSnapshot
  );
  // Keyed on the raw string so object values keep a stable identity.
  // Pass module-level decode/encode functions so these deps stay stable.
  const value = useMemo(() => decode(raw), [decode, raw]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved =
        typeof next === "function"
          ? (next as (prev: T) => T)(decode(read(key)))
          : next;
      write(key, encode(resolved));
    },
    [key, decode, encode]
  );

  return [value, set];
}
