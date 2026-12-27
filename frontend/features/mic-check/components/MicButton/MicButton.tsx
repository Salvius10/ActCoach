"use client";

import { MicIcon, Spinner, StopIcon } from "@/components/ui";
import styles from "./MicButton.module.css";

interface MicButtonProps {
  mode: "record" | "stop" | "busy";
  label: string;
  secondsLeft: number;
  maxSeconds: number;
  onClick?: () => void;
}

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function MicButton({
  mode,
  label,
  secondsLeft,
  maxSeconds,
  onClick,
}: MicButtonProps) {
  const isRecording = mode === "stop";
  const progress = isRecording ? Math.max(0, Math.min(1, secondsLeft / maxSeconds)) : 1;
  const dashOffset = CIRCUMFERENCE * (1 - progress);
  const toneClass = isRecording ? styles.recording : mode === "busy" ? styles.busy : styles.idle;

  return (
    <div className={styles.wrapper}>
      <svg aria-hidden="true" viewBox="0 0 136 136" className={styles.ringsSvg}>
        <circle
          cx="68"
          cy="68"
          r="62"
          fill={isRecording ? "rgb(239 68 68 / 0.08)" : "rgb(37 99 235 / 0.08)"}
          className={isRecording ? styles.recordingRing : styles.outerRing}
        />
        <circle
          cx="68"
          cy="68"
          r="50"
          fill={isRecording ? "rgb(239 68 68 / 0.14)" : "rgb(37 99 235 / 0.12)"}
          stroke={isRecording ? "rgb(239 68 68 / 0.35)" : "rgb(147 197 253 / 0.75)"}
          strokeWidth="1.5"
          className={isRecording ? undefined : styles.innerRing}
        />
        {isRecording && (
          <g transform="rotate(-90 68 68)">
            <circle
              cx="68"
              cy="68"
              r={RADIUS}
              fill="none"
              stroke="#dc2626"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              className={styles.progressRing}
            />
          </g>
        )}
      </svg>
      <button
        type="button"
        onClick={onClick}
        disabled={mode === "busy"}
        aria-label={label}
        className={`${styles.button} ${toneClass}`}
      >
        {mode === "record" && <MicIcon className="h-7 w-7" />}
        {mode === "stop" && <StopIcon className="h-6 w-6" />}
        {mode === "busy" && <Spinner size="md" />}
      </button>
    </div>
  );
}
