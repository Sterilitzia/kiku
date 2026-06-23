"use client";

import { useRef } from "react";

type Props = {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  height?: number; // px
  thumbHeight?: number; // px
  ariaLabel?: string;
};

export function VerticalSlider({
  min,
  max,
  step,
  value,
  onChange,
  disabled = false,
  height = 144,
  thumbHeight = 6,
  ariaLabel,
}: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef(false);
  const available = height - thumbHeight;

  function snap(raw: number): number {
    const snapped = Math.round(raw / step) * step;
    return Math.max(min, Math.min(max, snapped));
  }

  function valueToTopPx(v: number): number {
    const pct = (v - min) / (max - min); // 0 → bottom, 1 → top
    return available * (1 - pct);
  }

  function pointerYToValue(clientY: number): number {
    const track = trackRef.current;
    if (!track) return value;
    const rect = track.getBoundingClientRect();
    // localY is measured from the top of the track, with thumb-center alignment.
    const localY = clientY - rect.top - thumbHeight / 2;
    const pct = 1 - Math.max(0, Math.min(1, localY / available));
    return snap(min + pct * (max - min));
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.preventDefault();
    dragRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(pointerYToValue(e.clientY));
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    onChange(pointerYToValue(e.clientY));
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    dragRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    let delta = 0;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") delta = step;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") delta = -step;
    else if (e.key === "PageUp") delta = step * 4;
    else if (e.key === "PageDown") delta = -step * 4;
    else if (e.key === "Home") {
      e.preventDefault();
      onChange(max);
      return;
    } else if (e.key === "End") {
      e.preventDefault();
      onChange(min);
      return;
    }
    if (delta !== 0) {
      e.preventDefault();
      onChange(snap(value + delta));
    }
  }

  const topPx = valueToTopPx(value);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={`relative flex items-center justify-center group select-none touch-none focus-visible:outline-none ${
        disabled ? "cursor-default" : "cursor-pointer"
      }`}
      style={{ width: 20, height }}
    >
      {/* Track */}
      <div
        className="absolute bg-border"
        style={{ width: 2, height: "100%" }}
      />
      {/* Thumb */}
      <div
        className={`absolute transition-colors ${
          disabled
            ? "bg-fg-dim"
            : "bg-fg group-hover:bg-accent group-focus-visible:bg-accent"
        }`}
        style={{ width: 16, height: thumbHeight, top: topPx }}
      />
    </div>
  );
}
