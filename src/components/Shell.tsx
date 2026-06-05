"use client";

import { useState } from "react";
import { LeftSidebar } from "./LeftSidebar";
import { RightPlayer } from "./RightPlayer";
import { AddTrackModal } from "./AddTrackModal";

export function Shell({ children }: { children: React.ReactNode }) {
  const [addOpen, setAddOpen] = useState(false);

  return (
    <div className="grid h-full grid-cols-[240px_1fr_360px] text-sm">
      <LeftSidebar onAddTrack={() => setAddOpen(true)} />
      <main className="overflow-y-auto border-x border-border">{children}</main>
      <RightPlayer />
      {addOpen && <AddTrackModal onClose={() => setAddOpen(false)} />}
    </div>
  );
}
