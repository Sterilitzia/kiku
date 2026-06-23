"use client";

import { useNotifications } from "@/lib/notifications-context";

export function Notifications() {
  const { notifications, dismiss } = useNotifications();
  if (notifications.length === 0) return null;
  return (
    <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2 pointer-events-none max-w-sm">
      {notifications.map((n) => {
        const borderColor =
          n.kind === "error" ? "border-accent" : "border-fg";
        const titleColor =
          n.kind === "error"
            ? "text-accent"
            : n.kind === "success"
              ? "text-accent"
              : "text-fg-muted";
        const titleText =
          n.title ??
          (n.kind === "error"
            ? "error"
            : n.kind === "success"
              ? "added"
              : "info");
        return (
          <button
            key={n.id}
            onClick={() => dismiss(n.id)}
            className={`pointer-events-auto text-left bg-base border ${borderColor} px-4 py-3 shadow-lg hover:bg-surface transition-colors font-mono`}
            aria-label="dismiss notification"
          >
            <div
              className={`text-[10px] uppercase tracking-[0.25em] ${titleColor}`}
            >
              {titleText}
            </div>
            <div className="text-xs text-fg mt-1 break-words">
              {n.message}
            </div>
          </button>
        );
      })}
    </div>
  );
}
