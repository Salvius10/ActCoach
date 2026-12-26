"use client";

import { Children, type ReactNode } from "react";
import { btnPrimary, btnSecondary } from "./ui";

export function BannerButton({ children, onClick, primary = false }: { children: ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`${primary ? btnPrimary : btnSecondary} min-h-11! px-5 text-sm`}>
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
    <div
      role="alert"
      className="reveal relative overflow-hidden rounded-3xl bg-bad/[0.07] p-4 pl-5 text-ink shadow-[inset_0_0_0_1px_rgb(255_139_128/0.35)]"
    >
      <span aria-hidden="true" className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-bad shadow-[0_0_14px_rgb(255_139_128/0.8)]" />
      <p className="kicker text-bad">Cut</p>
      <p className="mt-1 text-base leading-relaxed">{message}</p>
      {Children.toArray(children).length > 0 && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** Small, non-blocking notes (API warnings, the auto-gain warning). */
export function WarningBanner({ warnings, onDismiss }: { warnings: string[]; onDismiss: () => void }) {
  if (warnings.length === 0) return null;
  return (
    <div
      role="status"
      className="reveal flex items-start gap-3 rounded-3xl bg-warn/[0.07] px-4 py-3 text-sm text-ink shadow-[inset_0_0_0_1px_rgb(247_170_98/0.3)]"
    >
      <ul className="flex-1 space-y-1 leading-relaxed">
        {warnings.map((w) => (
          <li key={w} className="flex gap-2.5">
            <span aria-hidden="true" className="kicker mt-0.5 text-warn">
              Note
            </span>
            <span>{w}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notes"
        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg text-muted transition-colors hover:text-ink"
      >
        ×
      </button>
    </div>
  );
}
