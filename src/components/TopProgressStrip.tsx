"use client";

import { usePlayer, usePlaybackTime } from "@/lib/player-context";

// Ambient playback progress — a 2px line pinned to the very top of the
// viewport that fills with the accent color as the current track plays.
// Hidden when nothing is playing. Sits above modals so it never disappears.
export function TopProgressStrip() {
  const { current, duration } = usePlayer();
  const currentTime = usePlaybackTime();
  if (!current || !duration || !isFinite(duration) || duration <= 0) {
    return null;
  }
  const progress = Math.min(1, Math.max(0, currentTime / duration));
  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2px] pointer-events-none z-[60]"
    >
      <div
        className="h-full bg-accent origin-left transition-transform duration-200 ease-linear"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}
