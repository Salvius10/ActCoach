"use client";

import { useEffect, useState } from "react";
import { APP_COPY } from "@/constants";
import { formatDelta, getVerdict, padNumber } from "@/utils";
import styles from "./ScoreHero.module.css";

interface ScoreHeroProps {
  scoreName: string;
  total: number;
  styleName: string;
  takeNumber: number;
  delta: number | null;
  onRetry: () => void;
  onNewScene: () => void;
}

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreHero({
  scoreName,
  total,
  styleName,
  takeNumber,
  delta,
  onRetry,
  onNewScene,
}: ScoreHeroProps) {
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setAnimated(true));
    return () => window.cancelAnimationFrame(id);
  }, [total]);

  const clamped = Math.max(0, Math.min(100, total));
  const targetOffset = CIRCUMFERENCE * (1 - clamped / 100);
  const currentOffset = animated ? targetOffset : CIRCUMFERENCE;

  return (
    <div className={styles.hero}>
      <div className={styles.left}>
        <div className={styles.ringWrap}>
          <svg aria-hidden="true" viewBox="0 0 100 100" className={styles.ringSvg}>
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke="rgb(255 255 255 / 0.22)"
              strokeWidth="8"
            />
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke="#ffffff"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={currentOffset}
              className={styles.progressCircle}
            />
          </svg>
          <span className={styles.scoreNumber}>{Math.round(clamped)}</span>
        </div>

        <div className={styles.meta}>
          <div className={styles.badges}>
            {styleName && <span className={styles.stylePill}>{styleName}</span>}
            {delta !== null && (
              <span className={styles.deltaPill}>
                {delta === 0 ? "Same" : `${formatDelta(delta)} pts`}
              </span>
            )}
          </div>
          <p className={styles.verdict}>{getVerdict(clamped)}</p>
          <p className={styles.scoreLabel}>
            {scoreName} · Take {padNumber(takeNumber)}
          </p>
        </div>
      </div>

      <div className={styles.actions}>
        <button type="button" onClick={onRetry} className={styles.primaryAction}>
          Take {padNumber(takeNumber + 1)}
        </button>
        <button type="button" onClick={onNewScene} className={styles.secondaryAction}>
          {APP_COPY.newScene}
        </button>
      </div>
    </div>
  );
}
