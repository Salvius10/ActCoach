"use client";

import type { ReactNode } from "react";

interface Props {
  /** The big RecordButton. */
  button: ReactNode;
  title: string;
  detail?: string;
  /** Title in the "recording" colour. */
  live?: boolean;
  children?: ReactNode;
}

/** Thumb-reachable bar stuck to the bottom of the screen: big button on the left, what's happening on the right. */
export function ControlBar({ button, title, detail, live = false, children }: Props) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 bg-linear-to-t from-stage-950 via-stage-950/95 to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="card flex items-center gap-4 px-4 py-4 sm:gap-6 sm:px-6">
        {button}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p
            aria-live="polite"
            className={`font-display text-2xl font-semibold leading-tight ${live ? "text-[#ff6b7f]" : "text-ink"}`}
          >
            {title}
          </p>
          {detail && <p className="text-sm leading-snug text-muted">{detail}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
