/** Small shared UI bits: button styles, spinner, icons, and a heading that takes focus when a screen opens. */

"use client";

import { useEffect, useRef, type ReactNode } from "react";

const btnBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold transition-colors " +
  "disabled:cursor-not-allowed disabled:opacity-50 active:translate-y-px";

export const btnPrimary = `${btnBase} bg-spot text-stage-950 hover:bg-spot-strong`;
export const btnSecondary = `${btnBase} border border-stage-600 bg-stage-800/80 text-ink hover:border-spot/70 hover:bg-stage-700`;
export const btnLink =
  "inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-spot underline-offset-4 hover:underline " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin-slow ${className}`}
    />
  );
}

const HEADING = "font-display text-2xl font-semibold leading-tight text-ink sm:text-3xl";

/** h2 that receives focus when its screen mounts, so screen readers announce the new step. */
export function ScreenHeading({
  children,
  id,
  lang,
  className = HEADING,
}: {
  children: ReactNode;
  id?: string;
  lang?: string;
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h2
      ref={ref}
      id={id}
      lang={lang}
      tabIndex={-1}
      className={className}
    >
      {children}
    </h2>
  );
}

type IconProps = { className?: string };

export function MicIcon({ className = "h-8 w-8" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  );
}

export function StopIcon({ className = "h-8 w-8" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  );
}

export function PlayIcon({ className = "h-8 w-8" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

export function SpotlightIcon({ className = "h-6 w-6" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 3h6l-1 5h-4L9 3Z" />
      <path d="M10 8 5 21h14L14 8" opacity="0.55" />
    </svg>
  );
}
