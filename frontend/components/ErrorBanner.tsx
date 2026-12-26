"use client";

import { Children, type ReactNode } from "react";
import { btnPrimary, btnSecondary } from "./ui";

export function BannerButton({ children, onClick, primary = false }: { children: ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={primary ? btnPrimary : btnSecondary}>
      {children}
    </button>
  );
}

/**
 * Blocking problem with the step the user is on. The message comes from the server and is written for users.
 * Children are the actions (BannerButton).
 */
export function ErrorBanner({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div role="alert" className="motion-safe:animate-rise rounded-2xl border border-bad/50 bg-bad/10 p-4 text-ink">
      <p className="flex gap-2 text-base leading-relaxed">
        <span aria-hidden="true" className="mt-0.5 font-bold text-bad">!</span>
        <span>{message}</span>
      </p>
      {Children.toArray(children).length > 0 && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** Small, non-blocking notes (API warnings, the auto-gain warning). */
export function WarningBanner({ warnings, onDismiss }: { warnings: string[]; onDismiss: () => void }) {
  if (warnings.length === 0) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-ink">
      <ul className="flex-1 space-y-1 leading-relaxed">
        {warnings.map((w) => (
          <li key={w} className="flex gap-2">
            <span aria-hidden="true" className="text-warn">●</span>
            <span>{w}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notes"
        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg text-muted hover:text-ink"
      >
        ×
      </button>
    </div>
  );
}
