"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_RECORDING_SECONDS, MIC_ERROR_MESSAGES, MIN_STOP_DELAY_MS } from "@/constants";
import type { MicErrorCode, MicInfo, MicStatus, RecordingFile } from "@/types";
import {
  checkMicSupport,
  getAudioExtension,
  mapMicException,
  pickRecordingMimeType,
  stopMediaTracks,
} from "@/utils";

export class MicError extends Error {
  readonly code: MicErrorCode;

  constructor(code: MicErrorCode) {
    super(MIC_ERROR_MESSAGES[code]);
    this.name = "MicError";
    this.code = code;
  }
}

export function useAudioRecorder(maxSeconds: number = MAX_RECORDING_SECONDS) {
  const [status, setStatus] = useState<MicStatus>("idle");
  const [secondsLeft, setSecondsLeft] = useState(maxSeconds);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const startedAtRef = useRef(0);
  const intervalRef = useRef<number | undefined>(undefined);
  const autoStopRef = useRef<number | undefined>(undefined);
  const rejectRef = useRef<((error: MicError) => void) | null>(null);

  const clearTimers = useCallback(() => {
    window.clearInterval(intervalRef.current);
    window.clearTimeout(autoStopRef.current);
    intervalRef.current = undefined;
    autoStopRef.current = undefined;
  }, []);

  const teardown = useCallback(() => {
    clearTimers();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          recorderRef.current = null;
        }
      }
    }
    stopMediaTracks(streamRef.current);
    streamRef.current = null;
    const reject = rejectRef.current;
    rejectRef.current = null;
    reject?.(new MicError("cancelled"));
  }, [clearTimers]);

  const release = useCallback(() => {
    teardown();
    setStatus("idle");
    setSecondsLeft(maxSeconds);
  }, [maxSeconds, teardown]);

  useEffect(() => teardown, [teardown]);

  const openMic = useCallback(async (): Promise<MicInfo> => {
    teardown();
    const unsupported = checkMicSupport();
    if (unsupported) throw new MicError(unsupported);
    setStatus("opening");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          autoGainControl: false,
          noiseSuppression: false,
          echoCancellation: false,
          channelCount: 1,
        },
      });
    } catch (error) {
      setStatus("idle");
      throw new MicError(mapMicException(error));
    }
    const track = stream.getAudioTracks()[0];
    if (!track) {
      stopMediaTracks(stream);
      setStatus("idle");
      throw new MicError("not-found");
    }
    const settings = track.getSettings();
    streamRef.current = stream;
    setStatus("ready");
    return {
      deviceId: settings.deviceId ?? "",
      autoGain: Boolean(settings.autoGainControl),
    };
  }, [teardown]);

  const hasMic = useCallback(() => {
    const track = streamRef.current?.getAudioTracks()[0];
    return Boolean(track && track.readyState === "live");
  }, []);

  const getStream = useCallback(() => streamRef.current, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    if (performance.now() - startedAtRef.current < MIN_STOP_DELAY_MS) return;
    recorder.stop();
  }, []);

  const record = useCallback((): Promise<RecordingFile> => {
    const stream = streamRef.current;
    if (!stream) return Promise.reject(new MicError("unknown"));
    return new Promise<RecordingFile>((resolve, reject) => {
      const mimeType = pickRecordingMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      } catch {
        teardown();
        setStatus("idle");
        reject(new MicError("unsupported"));
        return;
      }
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        clearTimers();
        const seconds = (performance.now() - startedAtRef.current) / 1000;
        const type = recorder.mimeType || mimeType || chunks[0]?.type || "audio/webm";
        const blob = new Blob(chunks, { type });
        recorderRef.current = null;
        rejectRef.current = null;
        stopMediaTracks(streamRef.current);
        streamRef.current = null;
        setStatus("idle");
        setSecondsLeft(maxSeconds);
        if (blob.size === 0) {
          reject(new MicError("empty"));
        } else {
          resolve({
            blob,
            mimeType: type,
            filename: `take.${getAudioExtension(type)}`,
            seconds,
          });
        }
      };
      recorder.onerror = () => {
        rejectRef.current = null;
        teardown();
        setStatus("idle");
        reject(new MicError("unknown"));
      };
      recorderRef.current = recorder;
      rejectRef.current = reject;
      try {
        recorder.start();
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
      intervalRef.current = window.setInterval(() => {
        const left = maxSeconds - (performance.now() - startedAtRef.current) / 1000;
        setSecondsLeft(Math.max(0, Math.ceil(left)));
      }, 200);
      autoStopRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, maxSeconds * 1000);
    });
  }, [clearTimers, maxSeconds, teardown]);

  return {
    status,
    secondsLeft,
    maxSeconds,
    openMic,
    hasMic,
    getStream,
    record,
    stop,
    release,
  };
}
