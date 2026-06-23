"use client";

import { useEffect, useMemo } from "react";
import { usePlayer, EQ_BANDS } from "@/lib/player-context";
import { combinedDb } from "@/lib/eq-response";
import { VerticalSlider } from "./VerticalSlider";

const PRESETS: Array<{ name: string; gains: number[] }> = [
  { name: "flat", gains: [0, 0, 0, 0, 0] },
  { name: "bass", gains: [6, 4, 0, -1, -2] },
  { name: "vocal", gains: [-2, -1, 3, 4, 1] },
  { name: "treble", gains: [-2, -1, 0, 3, 6] },
  { name: "v-curve", gains: [5, 1, -3, 1, 5] },
];

function formatGain(g: number) {
  const sign = g > 0 ? "+" : "";
  return `${sign}${g.toFixed(1)}`;
}

// Real-time frequency response of the cascaded biquad chain. Computed
// analytically (no AudioContext required) so it updates while dragging
// even before any song has played.
function EqCurve({
  enabled,
  gains,
}: {
  enabled: boolean;
  gains: number[];
}) {
  const WIDTH = 460;
  const HEIGHT = 96;
  const MIN_DB = -15;
  const MAX_DB = 15;
  const MIN_F = 20;
  const MAX_F = 20000;
  const NUM_POINTS = 140;

  const logMinF = Math.log10(MIN_F);
  const logMaxF = Math.log10(MAX_F);

  const dbToY = (db: number) =>
    HEIGHT - ((db - MIN_DB) / (MAX_DB - MIN_DB)) * HEIGHT;
  const fToX = (f: number) =>
    ((Math.log10(f) - logMinF) / (logMaxF - logMinF)) * WIDTH;

  const path = useMemo(() => {
    let d = "";
    for (let i = 0; i < NUM_POINTS; i++) {
      const t = i / (NUM_POINTS - 1);
      const f = Math.pow(10, logMinF + t * (logMaxF - logMinF));
      const db = combinedDb(f, EQ_BANDS, gains);
      const clamped = Math.max(MIN_DB, Math.min(MAX_DB, db));
      const x = t * WIDTH;
      const y = HEIGHT - ((clamped - MIN_DB) / (MAX_DB - MIN_DB)) * HEIGHT;
      d += i === 0 ? `M ${x.toFixed(2)} ${y.toFixed(2)}` : ` L ${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return d;
    // logMinF/logMaxF are constants; depend only on gains
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gains]);

  const zeroY = dbToY(0);
  const plus6Y = dbToY(6);
  const minus6Y = dbToY(-6);
  const curveStroke = enabled ? "var(--color-accent)" : "var(--color-fg-dim)";

  return (
    <div className="border border-border">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="block w-full"
        style={{ height: HEIGHT }}
      >
        {/* ±6 dB guides */}
        <line
          x1={0}
          y1={plus6Y}
          x2={WIDTH}
          y2={plus6Y}
          stroke="var(--color-border)"
          strokeWidth={0.5}
          opacity={0.5}
        />
        <line
          x1={0}
          y1={minus6Y}
          x2={WIDTH}
          y2={minus6Y}
          stroke="var(--color-border)"
          strokeWidth={0.5}
          opacity={0.5}
        />
        {/* 0 dB baseline */}
        <line
          x1={0}
          y1={zeroY}
          x2={WIDTH}
          y2={zeroY}
          stroke="var(--color-border)"
          strokeWidth={1}
          strokeDasharray="2 3"
        />
        {/* Band-center vertical guides */}
        {EQ_BANDS.map((band) => {
          const x = fToX(band.freq);
          return (
            <line
              key={band.freq}
              x1={x}
              y1={0}
              x2={x}
              y2={HEIGHT}
              stroke="var(--color-border)"
              strokeWidth={0.5}
              opacity={0.35}
            />
          );
        })}
        {/* Curve */}
        <path
          d={path}
          fill="none"
          stroke={curveStroke}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function EqualizerModal({ onClose }: { onClose: () => void }) {
  const {
    bandGains,
    eqEnabled,
    setBandGain,
    toggleEQ,
    resetEQ,
  } = usePlayer();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function applyPreset(gains: number[]) {
    gains.forEach((g, i) => setBandGain(i, g));
  }

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm grid place-items-center z-50"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-base border border-border w-[520px] max-w-[92vw] p-6"
      >
        <div className="flex items-baseline justify-between">
          <div className="text-[10px] uppercase tracking-[0.2em] text-fg-dim">
            equalizer
          </div>
          <button
            onClick={toggleEQ}
            className={`text-[10px] uppercase tracking-[0.2em] border px-3 py-1 transition-colors ${
              eqEnabled
                ? "border-accent text-accent"
                : "border-border text-fg-muted hover:text-fg"
            }`}
            aria-pressed={eqEnabled}
          >
            {eqEnabled ? "on" : "off"}
          </button>
        </div>

        <div className="mt-6">
          <EqCurve enabled={eqEnabled} gains={bandGains} />
        </div>

        <div
          className={`mt-4 flex justify-around items-end gap-3 h-52 ${
            eqEnabled ? "" : "opacity-40 pointer-events-none"
          }`}
        >
          {EQ_BANDS.map((band, i) => (
            <div key={band.freq} className="flex flex-col items-center gap-2 flex-1">
              <span className="text-[10px] text-fg-muted font-mono tabular-nums w-12 text-center">
                {formatGain(bandGains[i] ?? 0)}
              </span>
              <div className="flex-1 flex items-center justify-center">
                <VerticalSlider
                  min={-12}
                  max={12}
                  step={0.5}
                  value={bandGains[i] ?? 0}
                  onChange={(v) => setBandGain(i, v)}
                  disabled={!eqEnabled}
                  ariaLabel={`${band.label}Hz gain`}
                />
              </div>
              <span className="text-[10px] text-fg-dim font-mono">
                {band.label}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-6">
          <div className="text-[10px] text-fg-dim uppercase tracking-[0.2em] mb-2">
            presets
          </div>
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                onClick={() => applyPreset(p.gains)}
                disabled={!eqEnabled}
                className="text-[10px] uppercase tracking-[0.15em] border border-border text-fg-muted hover:text-fg hover:border-accent transition-colors px-3 py-1 disabled:opacity-40"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-between items-center">
          <button
            onClick={resetEQ}
            className="text-[10px] uppercase tracking-[0.2em] text-fg-muted hover:text-fg"
          >
            reset
          </button>
          <button
            onClick={onClose}
            className="text-[10px] uppercase tracking-[0.2em] text-fg-muted hover:text-fg"
          >
            close
          </button>
        </div>
      </div>
    </div>
  );
}
