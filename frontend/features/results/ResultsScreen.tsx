"use client";

import { getLanguageOption } from "@/constants";
import type { LanguageCode, TakeResult } from "@/types";
import { toWavDataUrl } from "@/utils";
import { FeedbackCard } from "./components/FeedbackCard";
import { ScoreBreakdown } from "./components/ScoreBreakdown";
import { ScoreHero } from "./components/ScoreHero";
import { WaveformPlayer } from "./components/WaveformPlayer";
import styles from "./ResultsScreen.module.css";

interface ResultsScreenProps {
  result: TakeResult;
  previousResult: TakeResult | null;
  takeUrl: string | null;
  language: LanguageCode;
  takeNumber: number;
  onRetry: () => void;
  onNewScene: () => void;
}

export function ResultsScreen({
  result,
  previousResult,
  takeUrl,
  language,
  takeNumber,
  onRetry,
  onNewScene,
}: ResultsScreenProps) {
  const htmlLang = getLanguageOption(language).htmlLang;
  const comparable =
    previousResult && previousResult.score_name === result.score_name ? previousResult : null;
  const totalDelta = comparable ? result.total - comparable.total : null;
  const heardText = result.words
    .map((word) => word.text)
    .filter(Boolean)
    .join(" ");

  return (
    <section aria-label="Results" className={styles.screen}>
      <ScoreHero
        scoreName={result.score_name}
        total={result.total}
        styleName={result.style}
        takeNumber={takeNumber}
        delta={totalDelta}
        onRetry={onRetry}
        onNewScene={onNewScene}
      />

      <div className={styles.middleGrid}>
        <FeedbackCard praise={result.praise} tips={result.tips} htmlLang={htmlLang} />
        <ScoreBreakdown bars={result.bars} previousBars={comparable?.bars ?? null} />
      </div>

      {(takeUrl || result.better_take) && (
        <div className={styles.playersGrid}>
          {takeUrl && <WaveformPlayer src={takeUrl} title="Your take" />}
          {result.better_take && (
            <WaveformPlayer src={toWavDataUrl(result.better_take)} title="Better take" accent />
          )}
        </div>
      )}

      {heardText && (
        <details className={styles.transcript}>
          <summary className={styles.transcriptSummary}>
            <span>Transcript</span>
            <span aria-hidden="true">+</span>
          </summary>
          <p lang={htmlLang} className={styles.transcriptText}>
            {heardText}
          </p>
        </details>
      )}
    </section>
  );
}
