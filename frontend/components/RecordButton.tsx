"use client";

import { MicIcon, PlayIcon, Spinner, StopIcon } from "./ui";

type Mode = "record" | "play" | "stop" | "busy";

interface Props {
  mode: Mode;
  /** Accessible name, e.g. "Stop recording". */
  label: string;
  onClick?: () => void;
  secondsLeft?: number;
  maxSeconds?: number;
}

const RADIUS = 55;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The big round thumb button for the mic check and takes: a tungsten disc, or a tally-red stop with a time ring. */
export function RecordButton({ mode, label, onClick, secondsLeft = 0, maxSeconds = 1 }: Props) {
  const recording = mode === "stop";
  const progress = recording ? Math.max(0, Math.min(1, secondsLeft / maxSeconds)) : 1;

  const disc =
    mode === "stop"
      ? "bg-[radial-gradient(circle_at_50%_30%,#ff6b7b,#ff3d52_55%,#c41f34)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_0_50px_-6px_rgb(255_61_82/0.8)]"
      : mode === "busy"
        ? "bg-stage-700 text-muted shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]"
        : "bg-[radial-gradient(circle_at_50%_28%,#ffe0a8,#f2b257_55%,#d9892f)] text-void shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] motion-safe:[animation:breathe_2.8s_ease-in-out_infinite]";

  return (
    <div className="relative h-28 w-28 shrink-0 sm:h-32 sm:w-32">
      {recording && (
        <span aria-hidden="true" className="absolute inset-3 rounded-full bg-tally/50 motion-safe:animate-pulse-ring" />
      )}
      <svg aria-hidden="true" viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="3" />
        {/* Tick marks around the dial, like a lens barrel. */}
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          stroke="rgb(255 255 255 / 0.18)"
          strokeWidth="3"
          strokeDasharray={`1 ${CIRCUMFERENCE / 50 - 1}`}
        />
        {recording && (
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            stroke="var(--color-tally)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        )}
      </svg>
      <button
        type="button"
        onClick={onClick}
        disabled={mode === "busy"}
        aria-label={label}
        className={`absolute inset-3 flex items-center justify-center rounded-full transition-[transform,background-color] duration-150 ease-out active:scale-[0.96] disabled:cursor-wait ${disc}`}
      >
        {mode === "record" && <MicIcon className="h-9 w-9" />}
        {mode === "play" && <PlayIcon className="h-9 w-9" />}
        {mode === "stop" && <StopIcon className="h-8 w-8" />}
        {mode === "busy" && <Spinner className="h-7 w-7" />}
      </button>
    </div>
  );
}

export function formatSeconds(s: number): string {
  const v = Math.max(0, Math.round(s));
  return `00:${String(v).padStart(2, "0")}`;
}
