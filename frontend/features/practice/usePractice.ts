"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AUTO_GAIN_WARNING } from "@/constants";
import { MicError, useAudioRecorder } from "@/hooks";
import { asApiError, getSceneCue, isSameMic } from "@/services";
import type { RecordingFile, SavedBaseline, Scene } from "@/types";
import type { ScriptFocus } from "./components/ScriptCard";

type PracticeStep =
  | "ready"
  | "opening"
  | "loading-cue"
  | "cue"
  | "cue-blocked"
  | "cue-failed"
  | "recording";

interface UsePracticeOptions {
  scene: Scene;
  savedBaseline: SavedBaseline;
  onTake: (take: RecordingFile) => void;
  onMicChanged: () => void;
  onSceneExpired: (message: string) => void;
  onWarning: (message: string) => void;
}

const CUE_PLAY_FAILED = "We couldn't play the other character's line.";

export function usePractice({
  scene,
  savedBaseline,
  onTake,
  onMicChanged,
  onSceneExpired,
  onWarning,
}: UsePracticeOptions) {
  const recorder = useAudioRecorder();
  const [step, setStep] = useState<PracticeStep>("ready");
  const [problem, setProblem] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const fallbackRef = useRef<number | undefined>(undefined);
  const runRef = useRef(0);

  useEffect(() => {
    getSceneCue(scene.scene_id).catch(() => undefined);
  }, [scene.scene_id]);

  const stopCue = useCallback(() => {
    window.clearTimeout(fallbackRef.current);
    fallbackRef.current = undefined;
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onplaying = null;
      audio.pause();
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  const cancelAll = useCallback(() => {
    runRef.current += 1;
    stopCue();
  }, [stopCue]);

  useEffect(() => cancelAll, [cancelAll]);

  const nextRun = () => {
    runRef.current += 1;
    return runRef.current;
  };

  const startRecording = async (run: number) => {
    stopCue();
    if (run !== runRef.current) return;
    setProblem(null);
    let take: RecordingFile;
    try {
      if (!recorder.hasMic()) {
        await recorder.openMic();
        if (run !== runRef.current) return;
      }
      setStep("recording");
      take = await recorder.record();
    } catch (err) {
      if (run !== runRef.current || (err instanceof MicError && err.code === "cancelled")) {
        return;
      }
      setStep("ready");
      setProblem(err instanceof MicError ? err.message : "Recording failed. Try again.");
      return;
    }
    if (run !== runRef.current) return;
    onTake(take);
  };

  const handleCueFailed = (message: string) => {
    stopCue();
    setProblem(message);
    setStep("cue-failed");
  };

  const playCue = async (run: number) => {
    stopCue();
    setProblem(null);
    setStep("loading-cue");
    let blob: Blob;
    try {
      blob = await getSceneCue(scene.scene_id);
    } catch (err) {
      if (run !== runRef.current) return;
      const apiError = asApiError(err);
      if (apiError.code === "SCENE_EXPIRED") {
        recorder.release();
        onSceneExpired(apiError.message);
        return;
      }
      handleCueFailed(apiError.message);
      return;
    }
    if (run !== runRef.current) return;

    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      void startRecording(run);
    };
    audio.onended = finish;
    audio.onerror = () => {
      if (!finished) handleCueFailed(CUE_PLAY_FAILED);
    };
    audio.onplaying = () => {
      window.clearTimeout(fallbackRef.current);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        fallbackRef.current = window.setTimeout(
          finish,
          (audio.duration - audio.currentTime) * 1000 + 1500,
        );
      }
    };
    setStep("cue");
    try {
      await audio.play();
    } catch (err) {
      if (run !== runRef.current || finished) return;
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setStep("cue-blocked");
      } else {
        handleCueFailed(CUE_PLAY_FAILED);
      }
    }
  };

  const begin = async () => {
    const run = nextRun();
    setProblem(null);
    setStep("opening");
    let deviceId: string;
    try {
      const mic = await recorder.openMic();
      deviceId = mic.deviceId;
      if (mic.autoGain) onWarning(AUTO_GAIN_WARNING);
    } catch (err) {
      if (run !== runRef.current) return;
      setStep("ready");
      setProblem(
        err instanceof MicError
          ? err.message
          : "We couldn't start your microphone. Try again.",
      );
      return;
    }
    if (run !== runRef.current) return;
    if (!isSameMic(savedBaseline, deviceId)) {
      recorder.release();
      onMicChanged();
      return;
    }
    await playCue(run);
  };

  const resumeCue = () => {
    const audio = audioRef.current;
    if (!audio) {
      void playCue(runRef.current);
      return;
    }
    setStep("cue");
    audio.play().catch(() => handleCueFailed(CUE_PLAY_FAILED));
  };

  const skipCue = () => {
    void startRecording(nextRun());
  };

  const retryCue = () => {
    void playCue(nextRun());
  };

  const isRecording = step === "recording";
  const isCuePlaying = step === "cue";
  const focus: ScriptFocus = isRecording
    ? "user"
    : step === "cue" || step === "loading-cue" || step === "cue-blocked"
      ? "partner"
      : null;

  let mode: "record" | "play" | "stop" | "busy" = "record";
  let label = "Start take: play partner line, then record yours";
  let onPrimaryClick: (() => void) | undefined = () => void begin();
  let title = "Start take";
  let detail = "Plays cue, then records your line";
  let canSkip = false;
  let badgeLabel = "Cue ready";

  switch (step) {
    case "opening":
      mode = "busy";
      label = "Opening microphone";
      onPrimaryClick = undefined;
      title = "Opening mic…";
      detail = "Allow access if prompted";
      badgeLabel = "Connecting";
      break;
    case "loading-cue":
      mode = "busy";
      label = "Loading partner cue";
      onPrimaryClick = undefined;
      title = "Loading cue…";
      detail = "Recording starts right after";
      canSkip = true;
      badgeLabel = "Loading";
      break;
    case "cue":
      mode = "busy";
      label = "Partner cue is playing";
      onPrimaryClick = undefined;
      title = "Listen carefully…";
      detail = "Your line starts right after";
      canSkip = true;
      badgeLabel = "Playing cue";
      break;
    case "cue-blocked":
      mode = "play";
      label = "Play partner cue";
      onPrimaryClick = resumeCue;
      title = "Tap to play cue";
      detail = "Browser needs one tap for audio";
      canSkip = true;
      badgeLabel = "Paused";
      break;
    case "cue-failed":
      mode = "record";
      label = "Record without cue";
      onPrimaryClick = skipCue;
      title = "Record your line";
      detail = "Cue unavailable — tap to start";
      badgeLabel = "No cue";
      break;
    case "recording":
      mode = "stop";
      label = `Stop recording, ${recorder.secondsLeft} seconds left`;
      onPrimaryClick = recorder.stop;
      title = "Recording your line";
      detail = "Tap stop when you finish";
      badgeLabel = "Recording";
      break;
  }

  return {
    recorder,
    step,
    focus,
    problem,
    mode,
    label,
    onPrimaryClick,
    title,
    detail,
    canSkip,
    canRetryCue: step === "cue-failed",
    isRecording,
    isCuePlaying,
    badgeLabel,
    skipCue,
    retryCue,
  };
}
