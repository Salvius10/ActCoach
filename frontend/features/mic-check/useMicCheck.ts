"use client";

import { useRef, useState } from "react";
import { AUTO_GAIN_WARNING, RESENDABLE_ERROR_CODES } from "@/constants";
import { MicError, useAudioRecorder } from "@/hooks";
import { asApiError, saveBaseline, submitMicCheck } from "@/services";
import type { LanguageCode, RecordingFile, SavedBaseline } from "@/types";
import { isResendableError } from "@/utils";

interface UseMicCheckOptions {
  language: LanguageCode;
  onDone: (saved: SavedBaseline, warnings: string[]) => void;
  onWarning: (message: string) => void;
}

export function useMicCheck({ language, onDone, onWarning }: UseMicCheckOptions) {
  const recorder = useAudioRecorder();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<{ message: string; resend: boolean } | null>(null);
  const lastRef = useRef<{ take: RecordingFile; deviceId: string } | null>(null);

  const upload = async (take: RecordingFile, deviceId: string) => {
    lastRef.current = { take, deviceId };
    setError(null);
    setUploading(true);
    try {
      const response = await submitMicCheck(take.blob, take.filename, language);
      const saved: SavedBaseline = {
        language,
        deviceId,
        baseline: response.baseline,
        savedAt: Date.now(),
      };
      saveBaseline(saved);
      onDone(saved, response.warnings);
    } catch (err) {
      const apiError = asApiError(err);
      setError({
        message: apiError.message,
        resend: isResendableError(apiError.code, RESENDABLE_ERROR_CODES),
      });
    } finally {
      setUploading(false);
    }
  };

  const start = async () => {
    setError(null);
    let deviceId: string;
    try {
      const mic = await recorder.openMic();
      deviceId = mic.deviceId;
      if (mic.autoGain) onWarning(AUTO_GAIN_WARNING);
    } catch (err) {
      setError({
        message:
          err instanceof MicError
            ? err.message
            : "We couldn't start your microphone. Try again.",
        resend: false,
      });
      return;
    }

    let take: RecordingFile;
    try {
      take = await recorder.record();
    } catch (err) {
      if (err instanceof MicError && err.code === "cancelled") return;
      setError({
        message: err instanceof MicError ? err.message : "Recording failed. Try again.",
        resend: false,
      });
      return;
    }

    await upload(take, deviceId);
  };

  const resend = () => {
    const last = lastRef.current;
    if (last) void upload(last.take, last.deviceId);
  };

  const isRecording = recorder.status === "recording";
  const isOpening = recorder.status === "opening" || recorder.status === "ready";
  const isBusy = isOpening || uploading;

  let statusTitle = "Tap the mic to begin";
  let statusDetail = "Tap stop once you finish reading.";
  if (isOpening) {
    statusTitle = "Opening your mic…";
    statusDetail = "Allow microphone access if prompted.";
  } else if (isRecording) {
    statusTitle = "Read the line clearly";
    statusDetail = "Tap stop when you finish.";
  } else if (uploading) {
    statusTitle = "Saving your voice profile…";
    statusDetail = "This only takes a few seconds.";
  }

  return {
    recorder,
    error,
    isRecording,
    isBusy,
    uploading,
    statusTitle,
    statusDetail,
    start,
    resend,
  };
}
