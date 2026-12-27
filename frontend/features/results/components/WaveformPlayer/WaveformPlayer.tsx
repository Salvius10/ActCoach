"use client";

import type { MouseEvent } from "react";
import { PauseIcon, PlayIcon } from "@/components/ui";
import { formatClock } from "@/utils";
import { useWaveformPlayer } from "./useWaveformPlayer";
import styles from "./WaveformPlayer.module.css";

interface WaveformPlayerProps {
  src: string;
  title: string;
  accent?: boolean;
}

const BARS = [
  32, 60, 42, 85, 55, 92, 46, 74, 34, 88, 62, 40, 78, 52, 68, 36, 82, 58, 44, 72, 30, 56, 48, 32,
];

export function WaveformPlayer({ src, title, accent = false }: WaveformPlayerProps) {
  const { audioRef, playing, time, duration, progress, toggle, seekRatio } =
    useWaveformPlayer(src);

  const handleSeek = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    seekRatio((event.clientX - rect.left) / rect.width);
  };

  return (
    <div className={`${styles.player} ${accent ? styles.accentPlayer : ""}`.trim()}>
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />

      <button
        type="button"
        onClick={toggle}
        aria-label={`${playing ? "Pause" : "Play"} ${title}`}
        className={`${styles.playButton} ${accent ? styles.accentButton : ""}`.trim()}
      >
        {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4" />}
      </button>

      <div className={styles.body}>
        <div className={styles.topRow}>
          <p className={styles.title}>{title}</p>
          <span className={styles.clock}>
            {formatClock(time)} / {formatClock(duration)}
          </span>
        </div>

        <button
          type="button"
          onClick={handleSeek}
          disabled={!duration}
          aria-label={`Seek ${title}`}
          className={styles.waveButton}
        >
          <svg aria-hidden="true" viewBox="0 0 192 24" className={styles.waveSvg}>
            {BARS.map((heightPercent, index) => {
              const barHeight = Math.max(4, Math.round((heightPercent / 100) * 20));
              const y = (24 - barHeight) / 2;
              const barProgress = index / BARS.length;
              const filled = barProgress < progress;
              return (
                <rect
                  key={index}
                  x={index * 8 + 1}
                  y={y}
                  width="5"
                  height={barHeight}
                  rx="2.5"
                  fill={filled ? "#2563eb" : accent ? "#93c5fd" : "#bfdbfe"}
                  className={styles.bar}
                />
              );
            })}
          </svg>
        </button>
      </div>
    </div>
  );
}
