"use client";

import { Heading } from "@/components/ui";
import { getLanguageOption } from "@/constants";
import type { RecordingFile, SavedBaseline, Scene } from "@/types";
import { padNumber } from "@/utils";
import { RecordDock } from "./components/RecordDock";
import { ScriptCard } from "./components/ScriptCard";
import { usePractice } from "./usePractice";
import styles from "./PracticeScreen.module.css";

interface PracticeScreenProps {
  scene: Scene;
  savedBaseline: SavedBaseline;
  takeNumber: number;
  readOnly?: boolean;
  onTake: (take: RecordingFile) => void;
  onMicChanged: () => void;
  onSceneExpired: (message: string) => void;
  onWarning: (message: string) => void;
}

export function PracticeScreen({
  scene,
  savedBaseline,
  takeNumber,
  readOnly = false,
  onTake,
  onMicChanged,
  onSceneExpired,
  onWarning,
}: PracticeScreenProps) {
  const practice = usePractice({
    scene,
    savedBaseline,
    onTake,
    onMicChanged,
    onSceneExpired,
    onWarning,
  });
  const htmlLang = getLanguageOption(scene.language).htmlLang;

  return (
    <section aria-labelledby="practice-title" className={styles.screen}>
      <div className={styles.topRow}>
        <div className={styles.titleGroup}>
          <span className={styles.takeLabel}>Take {padNumber(takeNumber)}</span>
          <Heading id="practice-title" as="h1" size="title" lang={htmlLang} autoFocus>
            {scene.title || "Untitled scene"}
          </Heading>
        </div>

        {!readOnly && (
          <span className={styles.statusPill}>
            <span
              aria-hidden="true"
              className={`${styles.dot} ${practice.isRecording ? styles.dotRecording : ""}`.trim()}
            />
            {practice.badgeLabel}
          </span>
        )}
      </div>

      <ScriptCard scene={scene} focus={readOnly ? null : practice.focus} />

      {!readOnly && (
        <RecordDock
          mode={practice.mode}
          title={practice.title}
          detail={practice.detail}
          label={practice.label}
          isRecording={practice.isRecording}
          isCuePlaying={practice.isCuePlaying}
          canSkip={practice.canSkip}
          canRetryCue={practice.canRetryCue}
          secondsLeft={practice.recorder.secondsLeft}
          problem={practice.problem}
          getStream={practice.recorder.getStream}
          onPrimaryClick={practice.onPrimaryClick}
          onSkipCue={practice.skipCue}
          onRetryCue={practice.retryCue}
        />
      )}
    </section>
  );
}
