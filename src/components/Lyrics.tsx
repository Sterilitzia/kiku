"use client";

import { useEffect, useState } from "react";
import { usePlayer, usePlaybackTime } from "@/lib/player-context";

type LrcLine = { time: number; text: string };
type LyricsData = { synced: LrcLine[] | null; plain: string | null };

const WINDOW = 12;

// Index of the last line whose timestamp has passed, or -1 before the first.
function findActiveIdx(lines: LrcLine[], time: number) {
  let i = -1;
  for (let j = 0; j < lines.length; j++) {
    if (lines[j].time <= time) i = j;
    else break;
  }
  return i;
}

export function Lyrics() {
  const { current } = usePlayer();
  const currentTime = usePlaybackTime();
  const songId = current?.id ?? null;
  // Tagged with the song it belongs to, so a stale result is never shown
  // and "loading" is simply "we have no result for this song yet".
  const [result, setResult] = useState<{
    songId: string;
    data: LyricsData | null;
  } | null>(null);

  useEffect(() => {
    if (!songId) return;
    let aborted = false;
    fetch(`/api/lyrics/${songId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!aborted) setResult({ songId, data: d as LyricsData | null });
      })
      .catch(() => {
        if (!aborted) setResult({ songId, data: null });
      });
    return () => {
      aborted = true;
    };
  }, [songId]);

  if (!current) return null;

  const loading = result?.songId !== current.id;
  const data = loading ? null : result.data;
  const activeIdx = data?.synced ? findActiveIdx(data.synced, currentTime) : -1;

  const wrap = "mt-10 select-none border border-border p-3";
  const label =
    "text-[10px] text-fg-dim mb-1.5 uppercase tracking-[0.2em]";

  if (loading) {
    return (
      <div className={wrap}>
        <div className={label}>lyrics</div>
        <div className="text-xs text-fg-dim leading-5">searching…</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className={wrap}>
        <div className={label}>lyrics</div>
        <div className="text-xs text-fg-dim leading-5">no lyrics found</div>
      </div>
    );
  }

  if (data.synced && data.synced.length > 0) {
    return <SyncedView lines={data.synced} activeIdx={activeIdx} />;
  }

  if (data.plain) {
    return (
      <div className={wrap}>
        <div className={label}>lyrics · unsynced</div>
        <pre className="text-xs text-fg-muted whitespace-pre-wrap leading-5 max-h-60 overflow-y-auto font-mono">
          {data.plain}
        </pre>
      </div>
    );
  }

  return (
    <div className={wrap}>
      <div className={label}>lyrics</div>
      <div className="text-xs text-fg-dim leading-5">instrumental</div>
    </div>
  );
}

function SyncedView({
  lines,
  activeIdx,
}: {
  lines: LrcLine[];
  activeIdx: number;
}) {
  // Slide a WINDOW-sized window over the lyric list, keeping activeIdx
  // centered when possible.
  const half = Math.floor(WINDOW / 2);
  let start = activeIdx - half;
  if (start < 0) start = 0;
  if (start + WINDOW > lines.length) start = Math.max(0, lines.length - WINDOW);
  const end = Math.min(lines.length, start + WINDOW);
  const visible = lines.slice(start, end);

  return (
    <div className="mt-10 select-none border border-border p-3">
      <div className="text-[10px] text-fg-dim mb-1.5 uppercase tracking-[0.2em]">
        lyrics
      </div>
      <div className="text-xs leading-5 font-mono">
        {visible.map((line, i) => {
          const absIdx = start + i;
          const isCurrent = absIdx === activeIdx;
          const distance = Math.abs(absIdx - activeIdx);
          let cls: string;
          if (isCurrent) cls = "text-[#ff6b6b]";
          else if (distance === 1) cls = "text-fg-muted";
          else cls = "text-fg-dim";
          return (
            <div
              key={absIdx}
              className={`${cls} truncate transition-colors duration-300`}
            >
              {line.text || "♪"}
            </div>
          );
        })}
      </div>
    </div>
  );
}
