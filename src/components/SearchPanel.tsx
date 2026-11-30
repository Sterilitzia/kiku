"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useNotifications } from "@/lib/notifications-context";

type SearchResult = {
  kind: "video" | "playlist";
  id: string;
  url: string;
  title: string;
  uploader: string | null;
  duration: number | null;
  videoCount: number | null;
  thumbnailUrl: string | null;
};

type Classified =
  | { kind: "search" }
  | { kind: "audio"; url: string }
  | { kind: "video"; url: string }
  | { kind: "playlist"; url: string };

function classify(input: string): Classified {
  const t = input.trim();
  if (!t) return { kind: "search" };
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return { kind: "search" };
  }
  if (/\.(mp3|m4a|ogg|opus)$/i.test(u.pathname)) return { kind: "audio", url: t };
  const host = u.hostname.toLowerCase();
  const isYt =
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtu.be" ||
    host.endsWith(".youtu.be");
  if (!isYt) return { kind: "search" };
  if (host === "youtu.be" || host.endsWith(".youtu.be"))
    return { kind: "video", url: t };
  if (u.pathname.startsWith("/playlist") && u.searchParams.get("list"))
    return { kind: "playlist", url: t };
  if (u.pathname.startsWith("/watch")) return { kind: "video", url: t };
  return { kind: "video", url: t };
}

function fmtDur(s: number | null) {
  if (!s || !isFinite(s)) return "—";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export function SearchPanel() {
  const router = useRouter();
  const { notify } = useNotifications();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ingestingId, setIngestingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [urlIngesting, setUrlIngesting] = useState(false);
  const [lastAddedKind, setLastAddedKind] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const classification = useMemo(() => classify(query), [query]);

  useEffect(() => {
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  useEffect(() => {
    // Non-search input and too-short queries are cleared in the input's
    // onChange handler; here we only run the debounced fetch.
    if (classification.kind !== "search") return;
    const q = query.trim();
    if (q.length < 2) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const handle = setTimeout(async () => {
      setLoading(true);
      setErr(null);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&limit=10`,
          { signal: ctrl.signal }
        );
        if (!res.ok) throw new Error(await res.text());
        const data = (await res.json()) as SearchResult[];
        if (!ctrl.signal.aborted) {
          setResults(data);
          setSelectedIndex(0);
        }
      } catch (e: unknown) {
        if ((e as Error).name === "AbortError") return;
        if (!ctrl.signal.aborted)
          setErr(e instanceof Error ? e.message : "search failed");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(handle);
      ctrl.abort();
    };
  }, [query, classification.kind]);

  async function ingestUrl() {
    if (classification.kind === "search" || urlIngesting) return;
    const kind = classification.kind;
    const sourceUrl = classification.url;
    const endpoint =
      kind === "audio"
        ? "/api/ingest/url"
        : kind === "playlist"
          ? "/api/ingest/youtube-album"
          : "/api/ingest/youtube";
    setUrlIngesting(true);
    setErr(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: sourceUrl }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      router.refresh();
      setLastAddedKind(kind);
      setQuery("");
      if (kind === "playlist") {
        const count = data?.songs?.length ?? 0;
        notify({
          kind: "success",
          title: "album added",
          message: `${data?.album ?? "Untitled album"} · ${count} ${
            count === 1 ? "track" : "tracks"
          }`,
        });
      } else {
        const title = data?.title ?? "track";
        const artist = data?.artist ? ` — ${data.artist}` : "";
        notify({
          kind: "success",
          title: "track added",
          message: `${title}${artist}`,
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ingest failed";
      setErr(msg);
      notify({ kind: "error", message: msg });
    } finally {
      setUrlIngesting(false);
      // Ingesting from a clicked control drops keyboard focus (the button
      // becomes disabled). Return it to the search input so Esc reliably
      // closes the modal and the next search can start without a click.
      inputRef.current?.focus();
    }
  }

  async function ingest(r: SearchResult) {
    if (ingestingId || addedIds.has(r.id)) return;
    setIngestingId(r.id);
    setErr(null);
    try {
      const endpoint =
        r.kind === "playlist"
          ? "/api/ingest/youtube-album"
          : "/api/ingest/youtube";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: r.url }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setAddedIds((prev) => {
        const next = new Set(prev);
        next.add(r.id);
        return next;
      });
      router.refresh();
      if (r.kind === "playlist") {
        const count = data?.songs?.length ?? 0;
        notify({
          kind: "success",
          title: "album added",
          message: `${data?.album ?? r.title} · ${count} ${count === 1 ? "track" : "tracks"}`,
        });
      } else {
        const title = data?.title ?? r.title;
        const artist = data?.artist ? ` — ${data.artist}` : "";
        notify({
          kind: "success",
          title: "track added",
          message: `${title}${artist}`,
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ingest failed";
      setErr(msg);
      notify({ kind: "error", message: msg });
    } finally {
      setIngestingId(null);
      // See ingestUrl(): restore focus so Esc closes the modal after a
      // click-to-ingest leaves focus on a now-disabled result button.
      inputRef.current?.focus();
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        autoFocus
        value={query}
        onChange={(e) => {
          const v = e.target.value;
          setQuery(v);
          setLastAddedKind(null);
          // Clear stale results when the input is no longer a live search.
          if (classify(v).kind !== "search" || v.trim().length < 2) {
            setResults(null);
            setLoading(false);
            setErr(null);
          }
        }}
        onKeyDown={(e) => {
          // A pasted url ingests directly on Enter; no list to navigate.
          if (classification.kind !== "search") {
            if (e.key === "Enter") {
              e.preventDefault();
              ingestUrl();
            }
            return;
          }
          const count = results?.length ?? 0;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (count > 0) setSelectedIndex((i) => Math.min(i + 1, count - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (count > 0) setSelectedIndex((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            const r = results?.[selectedIndex];
            if (r && !addedIds.has(r.id) && ingestingId === null) ingest(r);
          }
        }}
        placeholder="search youtube — artist, song, anything"
        className="mt-3 w-full bg-surface border border-border px-3 py-2 text-sm text-fg outline-none focus:border-accent placeholder:text-fg-dim"
        data-quick-search
      />

      {err && <div className="mt-3 text-xs text-accent">{err}</div>}
      {lastAddedKind && !query && !err && (
        <div className="mt-3 text-xs text-accent">
          added {lastAddedKind === "playlist" ? "album" : "track"} ✓
        </div>
      )}

      {(urlIngesting || ingestingId !== null) && (
        <div className="mt-4">
          <div className="relative h-[2px] bg-surface overflow-hidden">
            <div className="kiku-progress-sweep" />
          </div>
          <div className="mt-2 text-[10px] uppercase tracking-[0.2em] text-fg-dim truncate">
            {(() => {
              if (urlIngesting) {
                return classification.kind === "playlist"
                  ? "ingesting album…"
                  : "ingesting…";
              }
              const r = results?.find((x) => x.id === ingestingId);
              if (!r) return "ingesting…";
              return r.kind === "playlist"
                ? `ingesting album · ${r.title}`
                : `ingesting · ${r.title}`;
            })()}
          </div>
        </div>
      )}

      {classification.kind !== "search" && (
        <div className="mt-4">
          <div className="text-[10px] uppercase tracking-[0.2em] text-fg-dim mb-2">
            detected:{" "}
            {classification.kind === "playlist"
              ? "youtube playlist (full album)"
              : classification.kind === "video"
                ? "youtube video"
                : "audio file"}
          </div>
          <button
            onClick={ingestUrl}
            disabled={urlIngesting}
            className="px-3 py-1 text-xs border border-accent text-accent disabled:opacity-40"
          >
            {urlIngesting
              ? classification.kind === "playlist"
                ? "ingesting album…"
                : "ingesting…"
              : `ingest ${classification.kind === "playlist" ? "as album" : classification.kind}`}
          </button>
        </div>
      )}

      {classification.kind === "search" && loading && (
        <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-fg-dim">
          searching…
        </div>
      )}
      {classification.kind === "search" &&
        results !== null &&
        results.length === 0 &&
        !loading && (
          <div className="mt-3 text-[10px] uppercase tracking-[0.2em] text-fg-dim">
            no results
          </div>
        )}

      {classification.kind === "search" && results !== null && results.length > 0 && (
        <ul className="mt-4 max-h-96 overflow-y-auto border-t border-border">
          {results.map((r, idx) => {
            const added = addedIds.has(r.id);
            const ingesting = ingestingId === r.id;
            const selected = idx === selectedIndex;
            return (
              <li key={r.id} className="border-b border-border last:border-b-0">
                <button
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  onClick={() => ingest(r)}
                  onMouseMove={() => setSelectedIndex(idx)}
                  disabled={ingesting || added || ingestingId !== null}
                  className={`w-full flex items-center gap-3 p-2 text-left hover:bg-surface disabled:opacity-50 disabled:cursor-default transition-colors ${
                    selected ? "bg-surface" : ""
                  }`}
                >
                  <div className="w-16 h-12 bg-surface border border-border overflow-hidden shrink-0 grid place-items-center text-fg-dim text-xs">
                    {r.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={r.thumbnailUrl}
                        alt=""
                        className="w-full h-full object-cover"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      "—"
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {r.kind === "playlist" && (
                        <span className="text-[8px] uppercase tracking-[0.15em] text-accent border border-accent px-1 py-px shrink-0">
                          album
                        </span>
                      )}
                      <div
                        className={`text-sm truncate ${
                          added ? "text-fg-dim" : "text-fg"
                        }`}
                      >
                        {r.title}
                      </div>
                    </div>
                    <div className="text-[10px] text-fg-muted truncate">
                      {r.uploader ?? "—"}
                      {r.kind === "playlist" && r.videoCount
                        ? ` · ${r.videoCount} tracks`
                        : ""}
                    </div>
                  </div>
                  <div className="text-[10px] text-fg-dim shrink-0 w-24 text-right tabular-nums">
                    {ingesting
                      ? r.kind === "playlist"
                        ? "ingesting album…"
                        : "ingesting…"
                      : added
                        ? "added ✓"
                        : r.kind === "playlist"
                          ? "album"
                          : fmtDur(r.duration)}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
