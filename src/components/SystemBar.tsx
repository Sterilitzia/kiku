"use client";

import { useEffect, useState } from "react";

// Page-header status strip — wall clock + actual R2 bucket usage against
// Cloudflare's 10 GB free tier. Storage usage is fetched from /api/storage
// (server caches it for 5 min) so navigation doesn't hammer the bucket.
const GB = 1024 * 1024 * 1024;
const QUOTA_GB = 10;

function fmtClock(d: Date) {
  const h = d.getHours().toString().padStart(2, "0");
  const m = d.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

export function SystemBar() {
  const [time, setTime] = useState<string>("");
  const [usedBytes, setUsedBytes] = useState<number | null>(null);

  useEffect(() => {
    function update() {
      setTime(fmtClock(new Date()));
    }
    update();
    const now = new Date();
    const msToNextMinute =
      60_000 - (now.getSeconds() * 1000 + now.getMilliseconds());
    let interval: ReturnType<typeof setInterval> | null = null;
    const timeout = setTimeout(() => {
      update();
      interval = setInterval(update, 60_000);
    }, msToNextMinute);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/storage")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { usedBytes: number } | null) => {
        if (cancelled || !data) return;
        setUsedBytes(data.usedBytes);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const usedGB = usedBytes !== null ? usedBytes / GB : null;
  const pct =
    usedGB !== null ? Math.min(100, (usedGB / QUOTA_GB) * 100) : 0;

  return (
    <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-fg-dim font-mono">
      <span className="flex items-center gap-2">
        <span aria-hidden="true">r2</span>
        <span className="relative w-12 h-2 bg-surface border border-border overflow-hidden">
          <span
            className="absolute inset-y-0 left-0 bg-accent/70 transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </span>
        <span className="tabular-nums normal-case tracking-normal">
          {usedGB !== null ? usedGB.toFixed(2) : "—.—"} / {QUOTA_GB.toFixed(1)} gb
        </span>
      </span>
      <span aria-hidden="true">·</span>
      <span className="tabular-nums normal-case tracking-normal min-w-[2.6em] text-right">
        {time || "--:--"}
      </span>
    </div>
  );
}
