/** Shared UI: buttons, spinner, icons, a heading that takes focus when a screen opens, and the film leader. */

"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

const btnBase =
  "relative inline-flex min-h-13 items-center justify-center gap-2.5 rounded-full px-6 text-[0.95rem] font-semibold " +
  "tracking-tight select-none transition-[transform,background-color,box-shadow,filter,color] duration-150 ease-out " +
  "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45";

/** Tungsten key-light button. */
export const btnPrimary =
  `${btnBase} bg-[linear-gradient(180deg,#ffd796_0%,#f2b257_55%,#e2953a_100%)] text-void ` +
  "shadow-[inset_0_1px_0_rgb(255_255_255/0.55),inset_0_-1px_0_rgb(0_0_0/0.15),0_14px_34px_-12px_rgb(242_178_87/0.75)] " +
  "hover:brightness-[1.07]";

/** Glass button. */
export const btnSecondary =
  `${btnBase} bg-white/[0.045] text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] ` +
  "hover:bg-white/[0.08] hover:shadow-[inset_0_0_0_1px_rgb(242_178_87/0.45)]";

/** Small slate-style text link. */
export const btnLink =
  "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 font-mono text-[0.7rem] font-medium uppercase tracking-[0.2em] " +
  "text-spot transition-colors duration-150 hover:text-spot-strong disabled:pointer-events-none disabled:opacity-40";

/** Inline style helper for the stagger index used by the `reveal` / `line` / `meter-fill` utilities. */
export function stagger(i: number, extraMs = 0): CSSProperties {
  return { "--i": i, "--d": `${extraMs}ms` } as CSSProperties;
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin-slow ${className}`}
    />
  );
}

const HEADING = "font-display text-[2.4rem] leading-[1.02] tracking-[-0.015em] text-ink sm:text-5xl";

/** h2 that receives focus when its screen mounts, so screen readers announce the new step. */
export function ScreenHeading({
  children,
  id,
  lang,
  className = HEADING,
  style,
}: {
  children: ReactNode;
  id?: string;
  lang?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h2 ref={ref} id={id} lang={lang} tabIndex={-1} className={className} style={style}>
      {children}
    </h2>
  );
}

/**
 * Academy-leader countdown (3 · 2 · 1 with a sweeping hand). Decorative: pair it with real status text.
 * Numbers use negative delays so exactly one shows at any moment, from the very first frame.
 */
export function Leader({ size = 128 }: { size?: number }) {
  return (
    <div aria-hidden="true" className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full bg-black/30 shadow-[inset_0_0_0_1.5px_rgb(245_238_228/0.55)]" />
      <div className="absolute inset-[11%] rounded-full shadow-[inset_0_0_0_1px_rgb(245_238_228/0.22)]" />
      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-ink/20" />
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink/20" />
      <div
        className="absolute inset-0 rounded-full [animation:leader-sweep_1s_linear_infinite]"
        style={{
          background: "conic-gradient(from 0deg, rgb(242 178 87 / 0) 0deg, rgb(242 178 87 / 0.5) 88deg, transparent 90deg)",
        }}
      />
      {[3, 2, 1].map((n, i) => (
        <span
          key={n}
          className="absolute font-display text-[3.4rem] leading-none text-ink [animation:leader-count_3s_linear_infinite_both]"
          style={{ animationDelay: `${[0, -2, -1][i]}s`, fontSize: size * 0.42 }}
        >
          {n}
        </span>
      ))}
    </div>
  );
}

/** Three little bars that bounce while a voice is playing. */
export function Equalizer({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex h-3.5 items-end gap-[3px] ${className}`}>
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-[3px] origin-bottom rounded-full bg-current [animation:eq_900ms_ease-in-out_infinite]"
          style={{ height: "100%", animationDelay: `${i * -0.22}s` }}
        />
      ))}
    </span>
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

/** Optically centred: the triangle's visual weight sits left of its box, so it's nudged right. */
export function PlayIcon({ className = "h-8 w-8" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M8.5 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L10 4.64A1 1 0 0 0 8.5 5.5Z" />
    </svg>
  );
}

export function PauseIcon({ className = "h-8 w-8" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
    </svg>
  );
}

export function ArrowIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

export function SparkIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 2.5c.4 4.6 2.4 6.9 7 7.5-4.6.6-6.6 2.9-7 7.5-.4-4.6-2.4-6.9-7-7.5 4.6-.6 6.6-2.9 7-7.5Z" />
    </svg>
  );
}

/** Spotlight mark used as the logo. */
export function SpotlightIcon({ className = "h-6 w-6" }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
      <path d="M9 2.5h6l-1 5h-4l-1-5Z" fill="currentColor" />
      <path d="M10 8.2 4 21.5h16L14 8.2" fill="currentColor" opacity="0.22" />
      <path d="M10 8.2 4 21.5M14 8.2l6 13.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}
