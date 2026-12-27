"use client";

import type { ReactNode } from "react";
import { APP_COPY, QUICK_MOODS } from "@/constants";
import {
  ArrowRightIcon,
  HeartCrackIcon,
  MaskIcon,
  StarBurstIcon,
} from "@/components/ui";
import styles from "./MoodQuickCards.module.css";

interface MoodQuickCardsProps {
  disabled?: boolean;
  onSelect: (mood: string) => void;
}

const MOOD_ICONS: Record<string, ReactNode> = {
  "dying-villain": <MaskIcon className="h-5 w-5" />,
  "betrayed-friend": <HeartCrackIcon className="h-5 w-5" />,
  "lottery-winner": <StarBurstIcon className="h-5 w-5" />,
};

export function MoodQuickCards({ disabled = false, onSelect }: MoodQuickCardsProps) {
  return (
    <div className={styles.grid} role="group" aria-label={APP_COPY.quickMoodsLabel}>
      {QUICK_MOODS.map((mood) => (
        <button
          key={mood.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(mood.value)}
          className={styles.card}
        >
          <span className={styles.iconBox}>
            {MOOD_ICONS[mood.id] ?? MOOD_ICONS["dying-villain"]}
          </span>
          <span className={styles.textGroup}>
            <span className={styles.label}>{mood.label}</span>
            <span className={styles.subtitle}>{mood.subtitle}</span>
          </span>
          <ArrowRightIcon className={`${styles.arrow} h-4 w-4`} />
        </button>
      ))}
    </div>
  );
}
