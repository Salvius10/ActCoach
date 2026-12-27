"use client";

import { useEffect, useState } from "react";
import { CheckIcon } from "@/components/ui";
import { SCORE_BAR_LABELS, SCORE_SIDE_LABELS } from "@/constants";
import { SCORE_BAR_KEYS } from "@/types";
import type { ScoreBar, TakeResult } from "@/types";
import { formatDelta, formatScoreValue } from "@/utils";
import styles from "./ScoreBreakdown.module.css";

interface ScoreBreakdownProps {
  bars: TakeResult["bars"];
  previousBars?: TakeResult["bars"] | null;
}

export function ScoreBreakdown({ bars, previousBars }: ScoreBreakdownProps) {
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setAnimated(true));
    return () => window.cancelAnimationFrame(id);
  }, [bars]);

  const keys = SCORE_BAR_KEYS.filter((key) => bars[key]);
  if (keys.length === 0) return null;

  return (
    <div className={styles.card}>
      <h3 className={styles.heading}>Voice breakdown</h3>
      <ul className={styles.list}>
        {keys.map((key) => {
          const bar = bars[key] as ScoreBar;
          const percent =
            bar.of > 0 ? Math.max(0, Math.min(100, (bar.got / bar.of) * 100)) : 0;
          const onTarget = bar.side === "ok" && !bar.missed_word;
          const statusText =
            bar.side === "ok" && bar.missed_word
              ? "key pause missing"
              : SCORE_SIDE_LABELS[key][bar.side];
          const previous = previousBars?.[key];
          const delta = previous ? bar.got - previous.got : null;

          return (
            <li key={key} className={styles.row}>
              <div className={styles.topLine}>
                <div className={styles.labelGroup}>
                  <span className={styles.label}>{SCORE_BAR_LABELS[key]}</span>
                  <span className={onTarget ? styles.statusGood : styles.statusWarn}>
                    {onTarget && <CheckIcon className="h-3.5 w-3.5" />}
                    {statusText}
                  </span>
                </div>
                <div className={styles.numbers}>
                  {delta !== null && Math.abs(delta) >= 0.05 && (
                    <span className={styles.delta}>{formatDelta(delta)}</span>
                  )}
                  <span>
                    {formatScoreValue(bar.got)}/{bar.of}
                  </span>
                </div>
              </div>

              <svg
                aria-hidden="true"
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
                className={styles.meterSvg}
              >
                <defs>
                  <linearGradient id={`barGrad-${key}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={onTarget ? "#60a5fa" : "#93c5fd"} />
                    <stop offset="100%" stopColor={onTarget ? "#2563eb" : "#3b82f6"} />
                  </linearGradient>
                </defs>
                <rect x="0" y="0" width="100" height="8" rx="4" fill="#eff6ff" />
                <rect
                  x="0"
                  y="0"
                  width={animated ? percent : 0}
                  height="8"
                  rx="4"
                  fill={`url(#barGrad-${key})`}
                  className={styles.meterFill}
                />
              </svg>

              {bar.missed_word && (
                <p className={styles.hint}>Try a pause before “{bar.missed_word}”</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
