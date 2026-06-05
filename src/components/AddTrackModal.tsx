"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "url" | "youtube";

export function AddTrackModal({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("url");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const endpoint = mode === "url" ? "/api/ingest/url" : "/api/ingest/youtube";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: value.trim() }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `ingest failed (${res.status})`);
      }
      router.refresh();
      onClose();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "ingest failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm grid place-items-center z-50"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="bg-base border border-border w-[520px] max-w-[90vw] p-6"
      >
        <div className="text-[10px] uppercase tracking-[0.2em] text-fg-dim">
          add track
        </div>

        <div className="mt-4 flex gap-1 text-xs">
          {(["url", "youtube"] as Mode[]).map((m) => (
            <button
              type="button"
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 border ${
                mode === m
                  ? "border-accent text-accent"
                  : "border-border text-fg-muted hover:text-fg"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            mode === "url"
              ? "https://example.com/track.mp3"
              : "https://youtube.com/watch?v=..."
          }
          className="mt-4 w-full bg-surface border border-border px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        />

        {err && <div className="mt-3 text-xs text-accent">{err}</div>}

        <div className="mt-5 flex justify-end gap-3 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 text-fg-muted hover:text-fg"
          >
            cancel
          </button>
          <button
            type="submit"
            disabled={busy || !value.trim()}
            className="px-3 py-1 border border-accent text-accent disabled:opacity-40"
          >
            {busy ? "ingesting…" : "ingest"}
          </button>
        </div>
      </form>
    </div>
  );
}
