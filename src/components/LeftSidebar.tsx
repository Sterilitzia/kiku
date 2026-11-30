"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme, type Theme } from "@/lib/theme-context";
import { usePlayer } from "@/lib/player-context";
import { usePersistedState } from "@/lib/persisted-state";
import { EqualizerModal } from "./EqualizerModal";
import { ControlsModal } from "./ControlsModal";

const nav = [
  { href: "/", label: "songs" },
  { href: "/albums", label: "albums" },
  { href: "/playlists", label: "playlists" },
  { href: "/liked", label: "liked" },
];

const decodeOpen = (raw: string | null) => (raw == null ? null : raw === "1");
const encodeOpen = (open: boolean | null) => (open ? "1" : "0");

function useCollapsed(key: string, defaultOpen = true) {
  const [stored, setStored] = usePersistedState(
    `kiku-section-${key}`,
    decodeOpen,
    encodeOpen
  );
  const toggle = useCallback(
    () => setStored((o) => !(o ?? defaultOpen)),
    [setStored, defaultOpen]
  );
  return [stored ?? defaultOpen, toggle] as const;
}

export function LeftSidebar({
  onAddTrack,
  sidebarStats,
}: {
  onAddTrack: () => void;
  sidebarStats?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { eqEnabled, toggleEQ } = usePlayer();
  const [eqOpen, setEqOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);

  // Tab / Shift+Tab cycles through library nav routes. Skipped while typing
  // so form-focus management still works.
  useEffect(() => {
    function isTyping() {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return true;
      return el.isContentEditable;
    }
    function currentIdx() {
      for (let i = 0; i < nav.length; i++) {
        const n = nav[i];
        if (n.href === "/") {
          if (pathname === "/") return i;
        } else {
          if (pathname.startsWith(n.href)) return i;
        }
      }
      return -1;
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      if (isTyping()) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave ⌘⌥⌃-Tab alone
      e.preventDefault();
      const cur = currentIdx();
      const delta = e.shiftKey ? -1 : 1;
      const start = cur < 0 ? 0 : cur;
      const next = nav[(start + delta + nav.length) % nav.length];
      router.push(next.href);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname, router]);

  return (
    <aside className="flex flex-col h-full overflow-y-auto">
      <div className="px-5 py-5 flex items-center gap-2 shrink-0">
        <EarIcon className="w-5 h-5 text-fg shrink-0" />
        <span className="text-fg text-lg font-mono font-bold leading-none">
          kiku
        </span>
        <span className="text-fg-dim text-[10px] ml-auto font-mono">v0.1</span>
      </div>

      <Section sectionKey="library" label="library">
        <ul className="space-y-px">
          {nav.map((n) => {
            const active =
              n.href === "/"
                ? pathname === "/"
                : pathname.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  className={`flex items-center gap-3 pl-6 pr-2 py-1.5 text-sm transition-colors ${
                    active
                      ? "text-fg bg-surface"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  <span
                    className={`w-1 h-1 ${
                      active ? "bg-accent" : "bg-border"
                    }`}
                  />
                  {n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section sectionKey="settings" label="settings">
        <div className="pl-6 pr-3 py-1.5">
          <div className="text-[10px] text-fg-dim mb-1.5">theme</div>
          <div className="flex gap-1">
            {(["light", "dark"] as Theme[]).map((t) => {
              const active = theme === t;
              return (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  className={`flex-1 px-2 py-1 text-xs border transition-colors ${
                    active
                      ? "border-accent text-accent"
                      : "border-border text-fg-muted hover:text-fg"
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
        <div className="pl-6 pr-3 py-1.5 mt-1">
          <div className="text-[10px] text-fg-dim mb-1.5">equalizer</div>
          <div className="flex gap-1">
            <button
              onClick={toggleEQ}
              className={`flex-1 px-2 py-1 text-xs border transition-colors ${
                eqEnabled
                  ? "border-accent text-accent"
                  : "border-border text-fg-muted hover:text-fg"
              }`}
              aria-pressed={eqEnabled}
              aria-label="toggle equalizer"
            >
              {eqEnabled ? "on" : "off"}
            </button>
            <button
              onClick={() => setEqOpen(true)}
              className="flex-1 px-2 py-1 text-xs border border-border text-fg-muted hover:text-fg hover:border-accent transition-colors"
              aria-label="open equalizer"
            >
              edit
            </button>
          </div>
        </div>
        <div className="pl-6 pr-3 py-1.5 mt-1">
          <div className="text-[10px] text-fg-dim mb-1.5">controls</div>
          <button
            onClick={() => setControlsOpen(true)}
            className="w-full px-2 py-1 text-xs border border-border text-fg-muted hover:text-fg hover:border-accent transition-colors"
            aria-label="view controls"
          >
            view
          </button>
        </div>
      </Section>

      <div className="mt-auto shrink-0">
        {sidebarStats}
        <div className="p-3 border-t border-border">
          <button
            onClick={onAddTrack}
            className="w-full text-left px-2 py-2 text-sm text-fg-muted hover:text-fg hover:bg-surface transition-colors flex items-center gap-2"
          >
            <span className="text-accent">+</span> add track
          </button>
        </div>
      </div>
      {eqOpen && <EqualizerModal onClose={() => setEqOpen(false)} />}
      {controlsOpen && <ControlsModal onClose={() => setControlsOpen(false)} />}
    </aside>
  );
}

function Section({
  sectionKey,
  label,
  children,
}: {
  sectionKey: string;
  label: string;
  children: React.ReactNode;
}) {
  const [open, toggle] = useCollapsed(sectionKey, true);
  return (
    <div className="px-3 mt-5 shrink-0">
      <button
        onClick={toggle}
        className="w-full flex items-center gap-2 px-2 py-1 group"
        aria-expanded={open}
      >
        <span
          className={`text-fg-dim text-[8px] leading-none transition-transform duration-150 ${
            open ? "rotate-90" : ""
          }`}
        >
          ▶
        </span>
        <span className="text-[10px] uppercase tracking-[0.2em] text-fg-dim group-hover:text-fg-muted">
          {label}
        </span>
      </button>
      <div
        className={`mt-1 overflow-hidden transition-all duration-150 ${
          open ? "opacity-100" : "max-h-0 opacity-0 pointer-events-none"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function EarIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 8.5a6 6 0 1 1 12 0c0 6-3 5-3 8.5a3.5 3.5 0 0 1-7 0" />
      <path d="M9 12a3 3 0 1 1 6 0c0 1.5-1.5 2-2 3" />
    </svg>
  );
}
