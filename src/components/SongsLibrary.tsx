"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SongList } from "./SongRow";
import { usePlayer } from "@/lib/player-context";
import type { Draft, Song } from "@/lib/types";

export function SongsLibrary({
  songs,
  removeFromPlaylistId,
}: {
  songs: Song[];
  removeFromPlaylistId?: string;
}) {
  const router = useRouter();
  const { play } = usePlayer();
  const [q, setQ] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [drafts, setDrafts] = useState<Map<string, Draft>>(new Map());
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return songs;
    return songs.filter((s) => {
      const hay = [s.title, s.artist ?? "", s.album ?? ""]
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });
  }, [songs, q]);

  // Keep focused index inside the filtered range as the list changes.
  useEffect(() => {
    if (focusedIdx >= filtered.length) {
      setFocusedIdx(filtered.length - 1);
    }
  }, [filtered.length, focusedIdx]);

  // Auto-scroll the focused row into view.
  useEffect(() => {
    if (focusedIdx < 0) return;
    const el = document.querySelector(
      `[data-row-idx="${focusedIdx}"]`
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focusedIdx]);

  // Seed drafts when entering edit mode; clear when leaving.
  useEffect(() => {
    if (editMode) {
      const m = new Map<string, Draft>();
      for (const s of filtered) {
        m.set(s.id, {
          title: s.title,
          artist: s.artist ?? "",
          album: s.album ?? "",
        });
      }
      setDrafts(m);
    } else {
      setDrafts(new Map());
      setSaveErr(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode]);

  const onDraftChange = useCallback(
    (id: string, field: keyof Draft, value: string) => {
      setDrafts((prev) => {
        const cur = prev.get(id);
        if (!cur) return prev;
        const next = new Map(prev);
        next.set(id, { ...cur, [field]: value });
        return next;
      });
    },
    []
  );

  const saveAll = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setSaveErr(null);
    try {
      const reqs: Promise<Response>[] = [];
      for (const [id, draft] of drafts) {
        const orig = songs.find((s) => s.id === id);
        if (!orig) continue;
        const fields: Partial<Draft> = {};
        const t = draft.title.trim();
        if (!t) {
          setSaveErr("title cannot be empty");
          setSaving(false);
          return;
        }
        if (t !== orig.title) fields.title = t;
        const a = draft.artist.trim();
        if (a !== (orig.artist ?? "")) fields.artist = a;
        const al = draft.album.trim();
        if (al !== (orig.album ?? "")) fields.album = al;
        if (Object.keys(fields).length > 0) {
          reqs.push(
            fetch(`/api/songs/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(fields),
            })
          );
        }
      }
      const results = await Promise.all(reqs);
      const failed = results.filter((r) => !r.ok).length;
      if (failed > 0) {
        setSaveErr(`${failed} update${failed === 1 ? "" : "s"} failed`);
      } else {
        router.refresh();
        setEditMode(false);
      }
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : "save failed");
    } finally {
      setSaving(false);
    }
  }, [drafts, songs, router, saving]);

  // Global shortcuts:
  //   ⌘/Ctrl+E toggle edit, ⌘/Ctrl+S save, Esc cancel
  //   ↑/↓ navigate list (when not typing), Enter plays focused row
  useEffect(() => {
    function isTyping() {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return true;
      return el.isContentEditable;
    }

    function onKey(e: KeyboardEvent) {
      const cmd = e.metaKey || e.ctrlKey;
      if (cmd && (e.key === "e" || e.key === "E")) {
        e.preventDefault();
        setEditMode((m) => !m);
        return;
      }
      if (cmd && (e.key === "s" || e.key === "S")) {
        if (editMode) {
          e.preventDefault();
          saveAll();
        }
        return;
      }
      if (e.key === "Escape" && editMode) {
        e.preventDefault();
        setEditMode(false);
        return;
      }

      // List navigation — skip while typing or in edit mode.
      if (editMode || isTyping()) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIdx((i) => Math.min(filtered.length - 1, i < 0 ? 0 : i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && focusedIdx >= 0) {
        const s = filtered[focusedIdx];
        if (s) {
          e.preventDefault();
          play(s, filtered);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editMode, saveAll, filtered, focusedIdx, play]);

  // ↓ in the search input → blur and jump focus to first result.
  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && filtered.length > 0) {
      e.preventDefault();
      e.currentTarget.blur();
      setFocusedIdx(0);
    }
  }

  return (
    <>
      <div className="px-8 mt-6 flex items-center gap-3">
        <input
          ref={searchRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onSearchKey}
          placeholder="search title, artist, album…"
          className="flex-1 bg-surface border border-border px-3 py-2 text-sm text-fg outline-none focus:border-accent placeholder:text-fg-dim disabled:opacity-40"
          aria-label="search songs"
          disabled={editMode}
        />
        {q && !editMode && (
          <button
            onClick={() => setQ("")}
            className="text-fg-dim hover:text-fg text-xs"
          >
            clear
          </button>
        )}
        {!editMode ? (
          <button
            onClick={() => setEditMode(true)}
            className="text-[10px] uppercase tracking-[0.2em] text-fg-muted hover:text-fg border border-border px-3 py-2"
            title="⌘E"
          >
            edit
          </button>
        ) : (
          <>
            <button
              onClick={saveAll}
              disabled={saving}
              className="text-[10px] uppercase tracking-[0.2em] text-accent border border-accent px-3 py-2 disabled:opacity-40"
              title="⌘S"
            >
              {saving ? "saving…" : "save"}
            </button>
            <button
              onClick={() => setEditMode(false)}
              className="text-[10px] uppercase tracking-[0.2em] text-fg-muted hover:text-fg border border-border px-3 py-2"
              title="Esc"
            >
              cancel
            </button>
          </>
        )}
      </div>
      {q && !editMode && (
        <div className="px-8 mt-2 text-[10px] text-fg-dim uppercase tracking-[0.2em]">
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </div>
      )}
      {editMode && (
        <div className="px-8 mt-2 text-[10px] uppercase tracking-[0.2em] text-fg-dim">
          editing {filtered.length} tracks · ↑↓ row · tab field · ⌘s save · esc cancel
          {saveErr && (
            <span className="ml-3 normal-case tracking-normal text-accent">
              {saveErr}
            </span>
          )}
        </div>
      )}
      <SongList
        songs={filtered}
        editMode={editMode}
        drafts={drafts}
        onDraftChange={onDraftChange}
        focusedIdx={focusedIdx}
        removeFromPlaylistId={removeFromPlaylistId}
      />
    </>
  );
}
