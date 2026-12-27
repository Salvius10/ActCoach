"use client";

import { AudioWave, MicIcon, PlayIcon, Spinner, StopIcon } from "@/components/ui";
import { formatSeconds } from "@/utils";
import styles from "./RecordDock.module.css";

interface RecordDockProps {
  mode: "record" | "play" | "stop" | "busy";
  title: string;
  detail: string;
  label: string;
  isRecording: boolean;
  isCuePlaying: boolean;
  canSkip: boolean;
  canRetryCue: boolean;
  secondsLeft: number;
  problem: string | null;
  getStream: () => MediaStream | null;
  onPrimaryClick?: () => void;
  onSkipCue: () => void;
  onRetryCue: () => void;
}

export function RecordDock({
  mode,
  title,
  detail,
  label,
  isRecording,
  isCuePlaying,
  canSkip,
  canRetryCue,
  secondsLeft,
  problem,
  getStream,
  onPrimaryClick,
  onSkipCue,
  onRetryCue,
}: RecordDockProps) {
  return (
    <div>
      <div className={`${styles.dock} ${isRecording ? styles.dockRecording : ""}`.trim()}>
        <button
          type="button"
          onClick={onPrimaryClick}
          disabled={mode === "busy"}
          aria-label={label}
          className={`${styles.actionButton} ${isRecording ? styles.actionRecording : ""}`.trim()}
        >
          {mode === "record" && <MicIcon className="h-5 w-5" />}
          {mode === "play" && <PlayIcon className="h-5 w-5" />}
          {mode === "stop" && <StopIcon className="h-5 w-5" />}
          {mode === "busy" && <Spinner size="sm" />}
        </button>

        <div className={styles.info}>
          <p aria-live="polite" className={styles.title}>
            {title}
          </p>
          <p className={styles.detail}>{detail}</p>
        </div>

        <div className={styles.waveArea}>
          {isRecording ? (
            <AudioWave active tone="light" getStream={getStream} />
          ) : (
            <svg aria-hidden="true" viewBox="0 0 88 26" className="h-6 w-full">
              <rect x="4" y="9" width="4" height="8" rx="2" fill="#ffffff" opacity="0.5" className={isCuePlaying ? styles.eqBar : undefined} />
              <rect x="13" y="5" width="4" height="16" rx="2" fill="#ffffff" opacity="0.7" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay1}` : undefined} />
              <rect x="22" y="2" width="4" height="22" rx="2" fill="#ffffff" opacity="0.95" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay2}` : undefined} />
              <rect x="31" y="7" width="4" height="12" rx="2" fill="#ffffff" opacity="0.75" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay3}` : undefined} />
              <rect x="40" y="3" width="4" height="20" rx="2" fill="#ffffff" opacity="0.95" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay4}` : undefined} />
              <rect x="49" y="6" width="4" height="14" rx="2" fill="#ffffff" opacity="0.8" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay1}` : undefined} />
              <rect x="58" y="8" width="4" height="10" rx="2" fill="#ffffff" opacity="0.65" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay2}` : undefined} />
              <rect x="67" y="4" width="4" height="18" rx="2" fill="#ffffff" opacity="0.85" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay3}` : undefined} />
              <rect x="76" y="9" width="4" height="8" rx="2" fill="#ffffff" opacity="0.5" className={isCuePlaying ? `${styles.eqBar} ${styles.eqDelay4}` : undefined} />
            </svg>
          )}
        </div>

        {isRecording && <span className={styles.timer}>{formatSeconds(secondsLeft)}</span>}
        {canSkip && (
          <button type="button" onClick={onSkipCue} className={styles.sideAction}>
            Skip cue
          </button>
        )}
        {canRetryCue && (
          <button type="button" onClick={onRetryCue} className={styles.sideAction}>
            Retry cue
          </button>
        )}
      </div>

      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </div>
  );
}
