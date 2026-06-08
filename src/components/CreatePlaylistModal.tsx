"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function CreatePlaylistModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/playlists", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: n, description: description.trim() }),
      });
      if (!res.ok) throw new Error(await res.text());
      const created = await res.json();
      router.push(`/playlists/${created.id}`);
      router.refresh();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "create failed");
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
          new playlist
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="name"
          className="mt-4 w-full bg-surface border border-border px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        />
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="description (optional)"
          rows={3}
          className="mt-3 w-full bg-surface border border-border px-3 py-2 text-sm text-fg outline-none focus:border-accent resize-none"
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
            disabled={busy || !name.trim()}
            className="px-3 py-1 border border-accent text-accent disabled:opacity-40"
          >
            {busy ? "creating…" : "create"}
          </button>
        </div>
      </form>
    </div>
  );
}
