"use client";

import { useEffect } from "react";
import { SearchPanel } from "./SearchPanel";

export function AddTrackModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm grid place-items-center z-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-base border border-border w-[560px] max-w-[92vw] p-6"
      >
        <div className="flex items-baseline justify-between">
          <div className="text-[10px] uppercase tracking-[0.2em] text-fg-dim">
            add track
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 text-xs text-fg-muted hover:text-fg"
          >
            close
          </button>
        </div>

        <div className="mt-2 text-[10px] text-fg-dim">
          search youtube or paste a video / playlist / audio file url
        </div>

        <SearchPanel />
      </div>
    </div>
  );
}
