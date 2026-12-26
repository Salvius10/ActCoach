"use client";

import type { ReactNode } from "react";

interface Props {
  /** The big RecordButton. */
  button: ReactNode;
  title: string;
  detail?: string;
  /** Recording: tally-red title and a REC light. */
  live?: boolean;
  /** Right-aligned timecode, e.g. "00:17". */
  timecode?: string;
  /** Full-width strip under the row (the live waveform). */
  strip?: ReactNode;
  children?: ReactNode;
}

/** The camera deck: stuck to the bottom of the screen within thumb reach on phones; in the side column on desktop. */
export function ControlBar({ button, title, detail, live = false, timecode, strip, children }: Props) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 bg-linear-to-t from-void via-void/90 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:bg-none lg:static lg:mx-0 lg:p-0">
      <div
        className={`panel flex flex-col gap-3 px-4 py-4 transition-[box-shadow] duration-300 sm:px-5 ${
          live
            ? "shadow-[0_0_0_1px_rgb(255_61_82/0.45),0_0_60px_-20px_rgb(255_61_82/0.6),0_30px_60px_-32px_rgb(0_0_0/0.95)]!"
            : ""
        }`}
      >
        <div className="flex items-center gap-4 sm:gap-5">
          {button}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              {live ? (
                <span className="kicker flex items-center gap-1.5 text-tally">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-tally shadow-[0_0_10px_rgb(255_61_82)] motion-safe:animate-blink"
                  />
                  Rec
                </span>
              ) : (
                <span className="kicker text-muted">Standby</span>
              )}
              {timecode && (
                <span className={`font-mono text-sm tabular-nums ${live ? "text-ink" : "text-muted"}`}>{timecode}</span>
              )}
            </div>
            <p
              aria-live="polite"
              className={`font-display text-[1.75rem] leading-tight ${live ? "text-[#ff7a88]" : "text-ink"}`}
            >
              {title}
            </p>
            {detail && <p className="text-sm leading-snug text-muted">{detail}</p>}
            {children}
          </div>
        </div>
        {strip}
      </div>
    </div>
  );
}
