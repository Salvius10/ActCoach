"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { asApiError, getCue, type Scene } from "@/lib/api";
import { AUTO_GAIN_WARNING, MicError, useRecorder, type Recording } from "@/lib/recorder";
import { sameMic, type SavedBaseline } from "@/lib/storage";
import { ControlBar } from "./ControlBar";
import { LiveWave } from "./LiveWave";
import { RecordButton, formatSeconds } from "./RecordButton";
import { SceneCard, type SceneFocus } from "./SceneCard";
import { btnLink } from "./ui";

type Step = "ready" | "opening" | "loading-cue" | "cue" | "cue-blocked" | "cue-failed" | "recording";

interface Props {
  scene: Scene;
  saved: SavedBaseline;
  /** Take number on this scene, for the slate. */
  take?: number;
  onTake: (take: Recording) => void;
  /** The mic's deviceId differs from the one used for the mic check. */
  onMicChanged: () => void;
  onSceneExpired: (message: string) => void;
  onWarning: (message: string) => void;
}

const CUE_PLAY_FAILED = "We couldn't play the other character's line.";

/**
 * One take: tap -> mic (user gesture, needed on iOS) -> partner cue plays -> recording starts when it ends.
 * Recording never overlaps the cue, or the cue would leak into the take.
 */
export function Recorder({ scene, saved, take, onTake, onMicChanged, onSceneExpired, onWarning }: Props) {
  const rec = useRecorder();
  const [step, setStep] = useState<Step>("ready");
  const [problem, setProblem] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const fallbackRef = useRef<number | undefined>(undefined);
  /** Bumped on every new attempt and on unmount, so stale async steps stop. */
  const runRef = useRef(0);

  // Fetch the cue early so it plays straight after the tap. Cached per scene, so retries reuse it.
  useEffect(() => {
    getCue(scene.scene_id).catch(() => {
      // Shown when the user taps; nothing to do yet.
    });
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

  /** New run number: any older async step (a cue still loading, say) sees it's stale and stops. */
  function nextRun(): number {
    runRef.current += 1;
    return runRef.current;
  }

  async function startRecording(run: number) {
    stopCue();
    if (run !== runRef.current) return;
    setProblem(null);
    let take: Recording;
    try {
      // The stream can be gone (mic unplugged, or a dev hot reload released it); reopen it from this tap.
      if (!rec.hasMic()) {
        await rec.openMic();
        if (run !== runRef.current) return;
      }
      setStep("recording");
      take = await rec.record();
    } catch (e) {
      if (run !== runRef.current || (e instanceof MicError && e.problem === "cancelled")) return;
      setStep("ready");
      setProblem(e instanceof MicError ? e.message : "Recording failed. Try again.");
      return;
    }
    if (run !== runRef.current) return;
    onTake(take);
  }

  function cueFailed(message: string) {
    stopCue();
    setProblem(message);
    setStep("cue-failed");
  }

  async function playCue(run: number) {
    stopCue();
    setProblem(null);
    setStep("loading-cue");
    let blob: Blob;
    try {
      blob = await getCue(scene.scene_id);
    } catch (e) {
      if (run !== runRef.current) return;
      const err = asApiError(e);
      if (err.code === "SCENE_EXPIRED") {
        rec.release();
        onSceneExpired(err.message);
        return;
      }
      cueFailed(err.message);
      return;
    }
    if (run !== runRef.current) return;

    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      void startRecording(run);
    };
    audio.onended = finish;
    audio.onerror = () => {
      if (!done) cueFailed(CUE_PLAY_FAILED);
    };
    // Some mobile browsers occasionally skip "ended"; don't leave the user waiting.
    audio.onplaying = () => {
      window.clearTimeout(fallbackRef.current);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        fallbackRef.current = window.setTimeout(finish, (audio.duration - audio.currentTime) * 1000 + 1500);
      }
    };
    setStep("cue");
    try {
      await audio.play();
    } catch (e) {
      if (run !== runRef.current || done) return;
      if (e instanceof DOMException && e.name === "NotAllowedError") setStep("cue-blocked");
      else cueFailed(CUE_PLAY_FAILED);
    }
  }

  async function begin() {
    const run = nextRun();
    setProblem(null);
    setStep("opening");
    let deviceId: string;
    try {
      const mic = await rec.openMic();
      deviceId = mic.deviceId;
      if (mic.autoGain) onWarning(AUTO_GAIN_WARNING);
    } catch (e) {
      if (run !== runRef.current) return;
      setStep("ready");
      setProblem(e instanceof MicError ? e.message : "We couldn't start your microphone. Try again.");
      return;
    }
    if (run !== runRef.current) return;
    if (!sameMic(saved, deviceId)) {
      rec.release();
      onMicChanged();
      return;
    }
    await playCue(run);
  }

  /** The browser blocked autoplay: play from this tap instead. */
  function resumeCue() {
    const audio = audioRef.current;
    if (!audio) {
      void playCue(runRef.current);
      return;
    }
    setStep("cue");
    audio.play().catch(() => cueFailed(CUE_PLAY_FAILED));
  }

  function skipCue() {
    void startRecording(nextRun());
  }

  function retryCue() {
    void playCue(nextRun());
  }

  const recording = step === "recording";
  const focus: SceneFocus = recording
    ? "dialogue"
    : step === "cue" || step === "loading-cue" || step === "cue-blocked"
      ? "partner"
      : null;

  let mode: "record" | "play" | "stop" | "busy" = "record";
  let label = "Start the scene: play their line, then record yours";
  let onClick: (() => void) | undefined = () => void begin();
  let title = "Places, please";
  let detail = "Tap to hear their line. Recording starts the moment they finish.";
  let canSkip = false;

  switch (step) {
    case "opening":
      mode = "busy";
      label = "Getting your microphone";
      onClick = undefined;
      title = "Getting your mic…";
      detail = "Allow microphone access if your browser asks.";
      break;
    case "loading-cue":
      mode = "busy";
      label = "Loading their line";
      onClick = undefined;
      title = "Getting their line…";
      detail = "Recording starts when they finish.";
      canSkip = true;
      break;
    case "cue":
      mode = "busy";
      label = "Their line is playing";
      onClick = undefined;
      title = "Listen…";
      detail = "Your turn comes right after.";
      canSkip = true;
      break;
    case "cue-blocked":
      mode = "play";
      label = "Play their line";
      onClick = resumeCue;
      title = "Tap to hear their line";
      detail = "Your browser needs one more tap to play sound.";
      canSkip = true;
      break;
    case "cue-failed":
      mode = "record";
      label = "Skip the cue and record your line now";
      onClick = skipCue;
      title = "No cue this time";
      detail = "Tap the mic to record your line without it.";
      break;
    case "recording":
      mode = "stop";
      label = `Stop recording, ${rec.secondsLeft} seconds left`;
      onClick = rec.stop;
      title = "Your line!";
      detail = "Tap stop when you finish.";
      break;
  }

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(21rem,1fr)] lg:items-start lg:gap-10">
      <SceneCard scene={scene} focus={focus} take={take} />
      <div className="contents lg:sticky lg:top-24 lg:flex lg:flex-col lg:gap-4">
        <ControlBar
          live={recording}
          title={title}
          detail={detail}
          timecode={recording ? formatSeconds(rec.secondsLeft) : undefined}
          strip={recording ? <LiveWave active getStream={rec.getStream} /> : undefined}
          button={
            <RecordButton
              mode={mode}
              label={label}
              onClick={onClick}
              secondsLeft={rec.secondsLeft}
              maxSeconds={rec.maxSeconds}
            />
          }
        >
          {/* Problems live in the sticky bar so they're never scrolled out of sight. */}
          {problem && (
            <p role="alert" className="text-sm leading-snug text-bad">
              {problem}
            </p>
          )}
          {canSkip && (
            <div>
              <button type="button" onClick={skipCue} className={`${btnLink} -ml-2`}>
                Skip cue
              </button>
            </div>
          )}
          {step === "cue-failed" && (
            <div>
              <button type="button" onClick={retryCue} className={`${btnLink} -ml-2`}>
                Try the cue again
              </button>
            </div>
          )}
        </ControlBar>
        <DeckHints />
      </div>
    </div>
  );
}

/** Desktop only: what the deck will do, so the side column reads as a director's call sheet. */
function DeckHints() {
  return (
    <ol
      aria-hidden="true"
      className="hidden flex-col gap-3 rounded-3xl bg-white/[0.02] px-5 py-5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)] lg:flex"
    >
      {[
        ["Cue", "Their line plays first."],
        ["Action", "Recording starts when it ends. Say your line."],
        ["Cut", "Tap stop. Scoring takes a few seconds."],
      ].map(([k, v], i) => (
        <li key={k} className="flex items-baseline gap-3">
          <span className="kicker w-5 text-spot">{String(i + 1).padStart(2, "0")}</span>
          <span className="kicker w-14 text-ink">{k}</span>
          <span className="text-sm leading-snug text-muted">{v}</span>
        </li>
      ))}
    </ol>
  );
}
