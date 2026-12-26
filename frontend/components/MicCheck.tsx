"use client";

import { useRef, useState } from "react";
import { asApiError, micCheck } from "@/lib/api";
import { languageInfo, MIC_CHECK_LINES, PRIVACY_NOTE, type Lang } from "@/lib/lines";
import { AUTO_GAIN_WARNING, MicError, useRecorder, type Recording } from "@/lib/recorder";
import { saveBaseline, type SavedBaseline } from "@/lib/storage";
import { ControlBar } from "./ControlBar";
import { BannerButton, ErrorBanner } from "./ErrorBanner";
import { LiveWave } from "./LiveWave";
import { RecordButton, formatSeconds } from "./RecordButton";
import { ScreenHeading, btnLink, stagger } from "./ui";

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
      setError({
        message: e instanceof MicError ? e.message : "We couldn't start your microphone. Try again.",
        resend: false,
      });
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

  let title = "Ready when you are";
  let detail = "Tap the mic, then read the line above.";
  if (opening) {
    title = "Getting your mic…";
    detail = "Allow microphone access if your browser asks.";
  } else if (recording) {
    title = "Read the line";
    detail = "Tap stop when you finish.";
  } else if (uploading) {
    title = "Listening…";
    detail = "Learning how your everyday voice sounds.";
  }

  return (
    <section
      aria-labelledby="mic-check-title"
      className="flex flex-col gap-6 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-16"
    >
      <div className="contents lg:flex lg:flex-col lg:gap-7">
        <div className="flex flex-col gap-4">
          <p className="kicker reveal flex items-center gap-3 text-spot" style={stagger(0)}>
            <span aria-hidden="true" className="h-px w-8 bg-spot/60" />
            Sound check · {info.name}
          </p>
          <ScreenHeading
            id="mic-check-title"
            className="font-display text-[2.9rem] leading-[0.98] tracking-[-0.02em] text-ink sm:text-6xl lg:text-[5.25rem]"
          >
            <span className="line" style={stagger(0)}>
              <span>Read this in your</span>
            </span>
            <span className="line" style={stagger(1)}>
              <span>
                <em className="text-tungsten pr-[0.08em]">everyday</em> voice.
              </span>
            </span>
          </ScreenHeading>
          <p className="reveal text-muted lg:max-w-md lg:text-lg" style={stagger(3)}>
            Every take is measured against how you normally sound, so no acting here.
          </p>
        </div>
        <p className="reveal flex gap-2.5 text-sm leading-relaxed text-muted lg:max-w-md" style={stagger(5)}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="mt-0.5 h-4 w-4 shrink-0 text-spot"
          >
            <rect x="5" y="11" width="14" height="10" rx="2.5" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {PRIVACY_NOTE}
        </p>
        <div className="reveal" style={stagger(6)}>
          <button
            type="button"
            onClick={onChangeLanguage}
            className={`${btnLink} -ml-2`}
            disabled={recording || uploading}
          >
            Change language
          </button>
        </div>
      </div>

      <div className="contents lg:sticky lg:top-24 lg:flex lg:flex-col lg:gap-5">
        {notice && (
          <p
            role="status"
            className="reveal rounded-2xl bg-spot/[0.08] px-4 py-3 text-sm leading-relaxed text-ink shadow-[inset_0_0_0_1px_rgb(242_178_87/0.35)]"
          >
            {notice}
          </p>
        )}

        <figure
          className="frame panel reveal mx-1 flex flex-col gap-4 px-6 py-7 sm:px-8 lg:mx-0 lg:gap-6 lg:px-10 lg:py-10"
          style={stagger(4)}
        >
          <figcaption className="flex items-center justify-between">
            <span className="kicker text-muted">Slate · neutral read</span>
            <span className="kicker text-muted">{info.native}</span>
          </figcaption>
          <blockquote
            lang={info.htmlLang}
            className="font-display text-[1.95rem] leading-[1.22] text-ink sm:text-[2.35rem] lg:text-[2.9rem]"
          >
            “{MIC_CHECK_LINES[language]}”
          </blockquote>
        </figure>

        {error && (
          <ErrorBanner message={error.message}>
            {error.resend && (
              <BannerButton primary onClick={resend}>
                Try again
              </BannerButton>
            )}
          </ErrorBanner>
        )}

        <ControlBar
          live={recording}
          title={title}
          detail={detail}
          timecode={recording ? formatSeconds(rec.secondsLeft) : undefined}
          strip={recording ? <LiveWave active getStream={rec.getStream} /> : undefined}
          button={
            <RecordButton
              mode={recording ? "stop" : busy ? "busy" : "record"}
              label={
                recording
                  ? `Stop recording, ${rec.secondsLeft} seconds left`
                  : busy
                    ? "Please wait"
                    : "Record the mic-check line"
              }
              onClick={recording ? rec.stop : () => void start()}
              secondsLeft={rec.secondsLeft}
              maxSeconds={rec.maxSeconds}
            />
          }
        />
      </div>
    </section>
  );
}
