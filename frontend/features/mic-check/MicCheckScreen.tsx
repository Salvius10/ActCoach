"use client";

import { Alert, AudioWave, Button, Heading, Text } from "@/components/ui";
import { APP_COPY, MIC_CHECK_LINES, PRIVACY_NOTE, getLanguageOption } from "@/constants";
import type { LanguageCode, SavedBaseline } from "@/types";
import { formatSeconds } from "@/utils";
import { MicButton } from "./components/MicButton";
import { useMicCheck } from "./useMicCheck";
import styles from "./MicCheckScreen.module.css";

interface MicCheckScreenProps {
  language: LanguageCode;
  notice?: string | null;
  onDone: (saved: SavedBaseline, warnings: string[]) => void;
  onWarning: (message: string) => void;
}

export function MicCheckScreen({
  language,
  notice,
  onDone,
  onWarning,
}: MicCheckScreenProps) {
  const mic = useMicCheck({ language, onDone, onWarning });
  const languageInfo = getLanguageOption(language);

  return (
    <section aria-labelledby="mic-check-title" className={styles.screen}>
      <div className={styles.header}>
        <span className={styles.stepPill}>Mic check · {languageInfo.native}</span>
        <Heading id="mic-check-title" as="h1" size="title" align="center" autoFocus>
          Read in your normal voice
        </Heading>
      </div>

      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}

      <figure className={styles.quoteCard}>
        <span aria-hidden="true" className={styles.quoteMark}>
          “
        </span>
        <blockquote lang={languageInfo.htmlLang} className={styles.quote}>
          {MIC_CHECK_LINES[language]}
        </blockquote>
        {mic.isRecording && (
          <div className={styles.waveWrap}>
            <AudioWave active tone="danger" getStream={mic.recorder.getStream} />
          </div>
        )}
      </figure>

      {mic.error && (
        <div className={styles.errorBlock}>
          <Alert tone="error">
            <Text variant="body">{mic.error.message}</Text>
            {mic.error.resend && (
              <div className={styles.errorAction}>
                <Button size="sm" onClick={mic.resend}>
                  {APP_COPY.tryAgain}
                </Button>
              </div>
            )}
          </Alert>
        </div>
      )}

      <MicButton
        mode={mic.isRecording ? "stop" : mic.isBusy ? "busy" : "record"}
        label={
          mic.isRecording
            ? `Stop recording, ${mic.recorder.secondsLeft} seconds left`
            : mic.isBusy
              ? "Please wait"
              : "Record mic check"
        }
        secondsLeft={mic.recorder.secondsLeft}
        maxSeconds={mic.recorder.maxSeconds}
        onClick={mic.isRecording ? mic.recorder.stop : () => void mic.start()}
      />

      <div className={styles.controls}>
        <p aria-live="polite" className={styles.statusTitle}>
          {mic.statusTitle}
        </p>
        {mic.isRecording ? (
          <span className={styles.timer}>{formatSeconds(mic.recorder.secondsLeft)}</span>
        ) : (
          <Text variant="muted" align="center">
            {mic.statusDetail}
          </Text>
        )}
      </div>

      <Text variant="caption" align="center" className={styles.privacy}>
        {PRIVACY_NOTE}
      </Text>
    </section>
  );
}
