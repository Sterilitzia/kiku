"use client";

import { usePlayer } from "@/lib/player-context";

export function QueuePanel() {
  const { queue, current, play, removeFromQueue, clearQueue } = usePlayer();

  const currentIdx = current
    ? queue.findIndex((s) => s.id === current.id)
    : -1;
  const upNext = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue;

  return (
    <div className="mt-10 select-none border border-border p-3 overflow-hidden w-full max-w-full box-border">
      <div className="flex items-baseline justify-between pb-2 mb-1 border-b border-border">
        <div className="text-[10px] text-fg-dim uppercase tracking-[0.2em]">
          queue
          {upNext.length > 0 && (
            <span className="ml-2 text-fg-muted normal-case tracking-normal">
              {upNext.length}
            </span>
          )}
        </div>
        {upNext.length > 0 && (
          <button
            onClick={clearQueue}
            className="text-[10px] text-fg-dim hover:text-accent uppercase tracking-[0.2em] transition-colors"
          >
            clear
          </button>
        )}
      </div>

      {upNext.length === 0 ? (
        <div className="text-xs text-fg-dim leading-5 py-1">empty</div>
      ) : (
        <ul className="max-h-64 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {upNext.map((s, i) => (
            <li
              key={s.id}
              className="group grid grid-cols-[1.5rem_minmax(0,1fr)_1.25rem] gap-2 items-center py-1"
            >
              <span className="text-[10px] text-fg-dim font-mono tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              <button
                onClick={() => play(s, queue)}
                className="text-left text-xs truncate"
                title={s.artist ? `${s.title} — ${s.artist}` : s.title}
              >
                <span className="text-fg-muted group-hover:text-fg transition-colors">
                  {s.title}
                </span>
                {s.artist && (
                  <span className="text-fg-dim"> · {s.artist}</span>
                )}
              </button>
              <button
                onClick={() => removeFromQueue(s.id)}
                className="opacity-0 group-hover:opacity-100 text-fg-dim hover:text-accent text-base leading-none transition-opacity"
                aria-label="remove from queue"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
