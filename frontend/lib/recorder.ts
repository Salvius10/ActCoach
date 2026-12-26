"use client";

/**
 * One mic module for both the mic check and the take, so the settings are identical (BUILD.md §9).
 * Flow: openMic() inside a tap (iOS needs the user gesture) -> record() -> stop() or auto-stop at 25 s.
 * Mic tracks are released after every recording.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export const MAX_SECONDS = 25;
export const AUTO_GAIN_WARNING = "Your browser is adjusting the volume, so loudness may be less accurate.";
/** Ignore stop taps this soon after the start, so a double tap doesn't end the take instantly. */
export const MIN_STOP_MS = 800;

export type MicProblem = "insecure" | "unsupported" | "denied" | "not-found" | "in-use" | "empty" | "cancelled" | "unknown";

const MIC_MESSAGES: Record<MicProblem, string> = {
  insecure: "The microphone only works on a secure (https) page or on localhost. Open the app from its https link.",
  unsupported: "This browser can't record audio. Try the latest Chrome, Safari or Firefox.",
  denied: "We need your microphone to hear you. Allow mic access for this site in your browser settings, then try again.",
  "not-found": "We couldn't find a microphone. Connect one or check your device settings, then try again.",
  "in-use": "Your microphone is being used by another app. Close it and try again.",
  empty: "Nothing was recorded. Try again.",
  cancelled: "Recording was cancelled.",
  unknown: "We couldn't start your microphone. Try again.",
};

export class MicError extends Error {
  readonly problem: MicProblem;

  constructor(problem: MicProblem) {
    super(MIC_MESSAGES[problem]);
    this.name = "MicError";
    this.problem = problem;
  }
}

export interface MicInfo {
  /** From track.getSettings().deviceId; "" when the browser doesn't say. */
  deviceId: string;
  /** True when the browser kept auto gain on despite our request. */
  autoGain: boolean;
}

export interface Recording {
  blob: Blob;
  mimeType: string;
  /** take.webm / take.m4a: the extension must match so the server's ffmpeg can read it. */
  filename: string;
  seconds: number;
}

export type RecorderStatus = "idle" | "opening" | "ready" | "recording";

export function micSupport(): MicProblem | null {
  if (typeof window === "undefined") return "unsupported";
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return "unsupported";
  return null;
}

function problemFrom(e: unknown): MicProblem {
  const name = e instanceof DOMException || e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "not-found";
  if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") return "in-use";
  return "unknown";
}

export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return ["audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
}

export function extensionFor(mimeType: string): string {
  const t = mimeType.toLowerCase();
  if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "m4a";
  if (t.includes("ogg")) return "ogg";
  if (t.includes("wav")) return "wav";
  return "webm";
}

function stopTracks(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export function useRecorder(maxSeconds: number = MAX_SECONDS) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [secondsLeft, setSecondsLeft] = useState(maxSeconds);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const startedAtRef = useRef(0);
  const tickRef = useRef<number | undefined>(undefined);
  const autoStopRef = useRef<number | undefined>(undefined);
  const rejectRef = useRef<((e: MicError) => void) | null>(null);

  const clearTimers = useCallback(() => {
    window.clearInterval(tickRef.current);
    window.clearTimeout(autoStopRef.current);
    tickRef.current = undefined;
    autoStopRef.current = undefined;
  }, []);

  /** Drop everything (mic, recorder, timers) without touching React state. Safe on unmount. */
  const teardown = useCallback(() => {
    clearTimers();
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      if (rec.state !== "inactive") {
        try {
          rec.stop();
        } catch {
          // Already stopped.
        }
      }
    }
    stopTracks(streamRef.current);
    streamRef.current = null;
    const reject = rejectRef.current;
    rejectRef.current = null;
    reject?.(new MicError("cancelled"));
  }, [clearTimers]);

  /** Cancel any recording and release the mic. */
  const release = useCallback(() => {
    teardown();
    setStatus("idle");
    setSecondsLeft(maxSeconds);
  }, [teardown, maxSeconds]);

  useEffect(() => teardown, [teardown]);

  /** Call from a tap handler. Settings are BUILD.md §9 exactly. */
  const openMic = useCallback(async (): Promise<MicInfo> => {
    teardown();
    const unsupported = micSupport();
    if (unsupported) throw new MicError(unsupported);
    setStatus("opening");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false, channelCount: 1 },
      });
    } catch (e) {
      setStatus("idle");
      throw new MicError(problemFrom(e));
    }
    const track = stream.getAudioTracks()[0];
    if (!track) {
      stopTracks(stream);
      setStatus("idle");
      throw new MicError("not-found");
    }
    const settings = track.getSettings();
    streamRef.current = stream;
    setStatus("ready");
    return { deviceId: settings.deviceId ?? "", autoGain: Boolean(settings.autoGainControl) };
  }, [teardown]);

  /** Is a mic stream open and live? (Call from handlers, not during render.) */
  const hasMic = useCallback(() => {
    const track = streamRef.current?.getAudioTracks()[0];
    return Boolean(track && track.readyState === "live");
  }, []);

  /** The open mic stream, for the live waveform only. Call from effects or handlers, never during render. */
  const getStream = useCallback(() => streamRef.current, []);

  /** Stop now (big stop button). Ignored in the first MIN_STOP_MS. */
  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state !== "recording") return;
    if (performance.now() - startedAtRef.current < MIN_STOP_MS) return;
    rec.stop();
  }, []);

  /** Start recording on the stream from openMic(). Resolves when it stops (tap or 25 s). */
  const record = useCallback((): Promise<Recording> => {
    const stream = streamRef.current;
    if (!stream) return Promise.reject(new MicError("unknown"));
    return new Promise<Recording>((resolve, reject) => {
      const mimeType = pickMimeType();
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      } catch {
        teardown();
        setStatus("idle");
        reject(new MicError("unsupported"));
        return;
      }
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        clearTimers();
        const seconds = (performance.now() - startedAtRef.current) / 1000;
        const type = rec.mimeType || mimeType || chunks[0]?.type || "audio/webm";
        const blob = new Blob(chunks, { type });
        recorderRef.current = null;
        rejectRef.current = null;
        stopTracks(streamRef.current);
        streamRef.current = null;
        setStatus("idle");
        setSecondsLeft(maxSeconds);
        if (blob.size === 0) reject(new MicError("empty"));
        else resolve({ blob, mimeType: type, filename: `take.${extensionFor(type)}`, seconds });
      };
      rec.onerror = () => {
        rejectRef.current = null;
        teardown();
        setStatus("idle");
        reject(new MicError("unknown"));
      };
      recorderRef.current = rec;
      rejectRef.current = reject;
      try {
        rec.start();
      } catch {
        rejectRef.current = null;
        teardown();
        setStatus("idle");
        reject(new MicError("unknown"));
        return;
      }
      startedAtRef.current = performance.now();
      setStatus("recording");
      setSecondsLeft(maxSeconds);
      tickRef.current = window.setInterval(() => {
        const left = maxSeconds - (performance.now() - startedAtRef.current) / 1000;
        setSecondsLeft(Math.max(0, Math.ceil(left)));
      }, 200);
      autoStopRef.current = window.setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, maxSeconds * 1000);
    });
  }, [clearTimers, teardown, maxSeconds]);

  return { status, secondsLeft, maxSeconds, openMic, hasMic, getStream, record, stop, release };
}
