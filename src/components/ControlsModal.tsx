"use client";

import { useEffect } from "react";

export function ControlsModal({ onClose }: { onClose: () => void }) {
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
        className="bg-base border border-border w-[520px] max-w-[90vw] p-6"
      >
        <div className="flex items-baseline justify-between">
          <div className="text-[10px] uppercase tracking-[0.2em] text-fg-dim">
            controls
          </div>
          <button
            onClick={onClose}
            className="text-[10px] uppercase tracking-[0.2em] text-fg-muted hover:text-fg"
          >
            close
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <h3 className="text-[10px] uppercase tracking-[0.2em] text-fg-dim mb-2">global</h3>
            <div className="space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Space</span>
                <span className="text-fg-dim">Play/Pause</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">⌘/Ctrl + →</span>
                <span className="text-fg-dim">Next track</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">⌘/Ctrl + ←</span>
                <span className="text-fg-dim">Previous track</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Ctrl double-tap</span>
                <span className="text-fg-dim">Toggle shuffle</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Ctrl + (+/=)</span>
                <span className="text-fg-dim">Increase volume</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Ctrl + (-/_)</span>
                <span className="text-fg-dim">Decrease volume</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-[10px] uppercase tracking-[0.2em] text-fg-dim mb-2">navigation</h3>
            <div className="space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">⌘/Ctrl + F</span>
                <span className="text-fg-dim">Open search</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Tab</span>
                <span className="text-fg-dim">Cycle library nav</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Shift + Tab</span>
                <span className="text-fg-dim">Cycle backward</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-[10px] uppercase tracking-[0.2em] text-fg-dim mb-2">library</h3>
            <div className="space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">⌘/Ctrl + E</span>
                <span className="text-fg-dim">Toggle edit mode</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">⌘/Ctrl + S</span>
                <span className="text-fg-dim">Save changes</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">⌘/Ctrl + A</span>
                <span className="text-fg-dim">Select all</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">↑/↓</span>
                <span className="text-fg-dim">Navigate list</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Enter</span>
                <span className="text-fg-dim">Play focused</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Escape</span>
                <span className="text-fg-dim">Clear/cancel</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-[10px] uppercase tracking-[0.2em] text-fg-dim mb-2">modals</h3>
            <div className="space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-fg">Escape</span>
                <span className="text-fg-dim">Close modal</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}