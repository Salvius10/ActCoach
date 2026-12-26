"use client";

import { useEffect, useRef } from "react";

/**
 * A number that counts up once with an expo ease-out. It writes to the DOM directly (no re-render per frame).
 * Screen readers get the final value straight away; reduced motion shows it with no count.
 */
export function CountUp({ value, className = "", durationMs = 1500 }: { value: number; className?: string; durationMs?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const digits = String(Math.round(value)).length;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = Math.round(value);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = String(target);
      return;
    }
    const start = performance.now() + 250;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - start) / durationMs));
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);

  return (
    <span className={className}>
      {/* Fixed width in digits, so "/100" doesn't shift while it counts. */}
      <span ref={ref} aria-hidden="true" className="inline-block text-right tabular-nums" style={{ minWidth: `${digits * 0.62}em` }}>
        0
      </span>
      <span className="sr-only">{Math.round(value)}</span>
    </span>
  );
}
