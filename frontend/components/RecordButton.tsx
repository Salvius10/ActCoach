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

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The big round thumb button used for the mic check and for takes. */
export function RecordButton({ mode, label, onClick, secondsLeft = 0, maxSeconds = 1 }: Props) {
  const recording = mode === "stop";
  const progress = recording ? Math.max(0, Math.min(1, secondsLeft / maxSeconds)) : 1;
  const colour =
    mode === "stop"
      ? "bg-curtain text-ink hover:bg-[#c7344b]"
      : mode === "busy"
        ? "bg-stage-700 text-muted"
        : "bg-spot text-stage-950 hover:bg-spot-strong";

  return (
    <div className="relative h-32 w-32 shrink-0">
      {recording && (
        <span aria-hidden="true" className="absolute inset-0 rounded-full bg-curtain/60 motion-safe:animate-pulse-ring" />
      )}
      <svg aria-hidden="true" viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="5" />
        {recording && (
          <circle
            cx="60"
            cy="60"
            r={RADIUS}
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth="5"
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
        className={`absolute inset-3 flex items-center justify-center rounded-full shadow-[0_0_40px_-8px_rgb(244_181_74/0.55)] transition-colors disabled:cursor-wait ${colour}`}
      >
        {mode === "record" && <MicIcon className="h-10 w-10" />}
        {mode === "play" && <PlayIcon className="h-10 w-10" />}
        {mode === "stop" && <StopIcon className="h-10 w-10" />}
        {mode === "busy" && <Spinner className="h-8 w-8" />}
      </button>
    </div>
  );
}

export function formatSeconds(s: number): string {
  const v = Math.max(0, Math.round(s));
  return `0:${String(v).padStart(2, "0")}`;
}
