"use client";

import { useRef, useState } from "react";
import { asApiError, micCheck } from "@/lib/api";
import { languageInfo, MIC_CHECK_LINES, PRIVACY_NOTE, type Lang } from "@/lib/lines";
import { AUTO_GAIN_WARNING, MicError, useRecorder, type Recording } from "@/lib/recorder";
import { saveBaseline, type SavedBaseline } from "@/lib/storage";
import { ControlBar } from "./ControlBar";
import { BannerButton, ErrorBanner } from "./ErrorBanner";
import { RecordButton, formatSeconds } from "./RecordButton";
import { ScreenHeading, Spinner, btnLink } from "./ui";

interface Props {
  language: Lang;
  /** Why we're asking again (mic changed, server asked for it). */
  notice?: string | null;
  onDone: (saved: SavedBaseline, warnings: string[]) => void;
  onWarning: (message: string) => void;
  onChangeLanguage: () => void;
}

/** Codes where sending the same recording again can work. */
const RESEND = new Set(["BUSY", "LIMIT_REACHED", "NETWORK", "TIMEOUT", "BAD_RESPONSE", "UNKNOWN"]);

export function MicCheck({ language, notice, onDone, onWarning, onChangeLanguage }: Props) {
  const rec = useRecorder();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<{ message: string; resend: boolean } | null>(null);
  const lastRef = useRef<{ take: Recording; deviceId: string } | null>(null);
  const info = languageInfo(language);

  async function upload(take: Recording, deviceId: string) {
    lastRef.current = { take, deviceId };
    setError(null);
    setUploading(true);
    try {
      const res = await micCheck(take.blob, take.filename, language);
      const saved: SavedBaseline = { language, deviceId, baseline: res.baseline, savedAt: Date.now() };
      saveBaseline(saved); // If storage is blocked the baseline still lasts for this visit.
      onDone(saved, res.warnings);
    } catch (e) {
      const err = asApiError(e);
      setError({ message: err.message, resend: RESEND.has(err.code) || err.code.startsWith("HTTP_5") });
    } finally {
      setUploading(false);
    }
  }

  async function start() {
    setError(null);
    let deviceId: string;
    try {
      const mic = await rec.openMic();
      deviceId = mic.deviceId;
      if (mic.autoGain) onWarning(AUTO_GAIN_WARNING);
    } catch (e) {
      setError({ message: e instanceof MicError ? e.message : "We couldn't start your microphone. Try again.", resend: false });
      return;
    }
    let take: Recording;
    try {
      take = await rec.record();
    } catch (e) {
      if (e instanceof MicError && e.problem === "cancelled") return;
      setError({ message: e instanceof MicError ? e.message : "Recording failed. Try again.", resend: false });
      return;
    }
    await upload(take, deviceId);
  }

  const recording = rec.status === "recording";
  const opening = rec.status === "opening" || rec.status === "ready";
  const busy = opening || uploading;

  function resend() {
    const last = lastRef.current;
    if (last) void upload(last.take, last.deviceId);
  }

  let title = "Ready?";
  let detail = "Tap the mic, then read the line above.";
  if (opening) {
    title = "Getting your mic…";
    detail = "Allow microphone access if your browser asks.";
  } else if (recording) {
    title = "Read the line";
    detail = "Tap stop when you finish.";
  } else if (uploading) {
    title = "Listening…";
    detail = "Learning how your normal voice sounds.";
  }

  return (
    <section aria-labelledby="mic-check-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-spot">Mic check · {info.name}</p>
        <ScreenHeading id="mic-check-title">Read this in your normal voice.</ScreenHeading>
        <p className="text-muted">So every take is compared with how you normally sound.</p>
      </div>

      {notice && (
        <p role="status" className="rounded-2xl border border-spot/40 bg-spot/10 px-4 py-3 text-sm leading-relaxed">
          {notice}
        </p>
      )}

      <blockquote lang={info.htmlLang} className="card px-5 py-6 text-xl font-medium leading-relaxed text-ink sm:text-2xl">
        “{MIC_CHECK_LINES[language]}”
      </blockquote>

      <p className="text-sm leading-relaxed text-muted">
        <span aria-hidden="true">🔒 </span>
        {PRIVACY_NOTE}
      </p>

      {error && (
        <ErrorBanner message={error.message}>
          {error.resend && (
            <BannerButton primary onClick={resend}>
              Try again
            </BannerButton>
          )}
        </ErrorBanner>
      )}

      <div>
        <button type="button" onClick={onChangeLanguage} className={`${btnLink} -ml-2`} disabled={recording || uploading}>
          Change language
        </button>
      </div>

      <ControlBar
        live={recording}
        title={title}
        detail={detail}
        button={
          <RecordButton
            mode={recording ? "stop" : busy ? "busy" : "record"}
            label={recording ? `Stop recording, ${rec.secondsLeft} seconds left` : busy ? "Please wait" : "Record the mic-check line"}
            onClick={recording ? rec.stop : () => void start()}
            secondsLeft={rec.secondsLeft}
            maxSeconds={rec.maxSeconds}
          />
        }
      >
        {recording && (
          <p className="text-lg font-semibold tabular-nums text-ink">
            {formatSeconds(rec.secondsLeft)} <span className="text-sm font-normal text-muted">left</span>
          </p>
        )}
        {uploading && <Spinner className="h-5 w-5 text-spot" />}
      </ControlBar>
    </section>
  );
}
