"use client";

import { useEffect, useState } from "react";
import { LeftSidebar } from "./LeftSidebar";
import { RightPlayer } from "./RightPlayer";
import { AddTrackModal } from "./AddTrackModal";
import { TopProgressStrip } from "./TopProgressStrip";

export function Shell({
  children,
  sidebarStats,
}: {
  children: React.ReactNode;
  sidebarStats?: React.ReactNode;
}) {
  const [addOpen, setAddOpen] = useState(false);

  // ⌘/Ctrl+F opens the search modal. If it's already open, focuses the
  // search input. Overrides the browser's find-in-page intentionally.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key !== "f" && e.key !== "F") return;
      e.preventDefault();
      if (!addOpen) {
        setAddOpen(true);
      } else {
        const input = document.querySelector(
          "[data-quick-search]"
        ) as HTMLInputElement | null;
        input?.focus();
        input?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addOpen]);

  return (
    <div className="grid h-full grid-cols-[240px_1fr_360px] text-sm">
      <LeftSidebar
        onAddTrack={() => setAddOpen(true)}
        sidebarStats={sidebarStats}
      />
      <main className="overflow-y-auto border-x border-border [contain:strict]">{children}</main>
      <RightPlayer />
      <TopProgressStrip />
      {addOpen && <AddTrackModal onClose={() => setAddOpen(false)} />}
    </div>
  );
}
