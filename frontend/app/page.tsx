"use client";

/**
 * One page, one state machine (BUILD.md §9):
 *   language -> mic-check -> scene (pick mood -> cue -> recording, inside <Recorder>) -> analysing -> results
 *   results -> "Try again" (same scene, shows the change per bar) or "New scene".
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { BannerButton, ErrorBanner, WarningBanner } from "@/components/ErrorBanner";
import { LanguagePicker } from "@/components/LanguagePicker";
import { MicCheck } from "@/components/MicCheck";
import { MoodPicker } from "@/components/MoodPicker";
import { Recorder } from "@/components/Recorder";
import { Results } from "@/components/Results";
import { SceneCard } from "@/components/SceneCard";
import { ScreenHeading, Spinner, SpotlightIcon, btnLink, btnPrimary } from "@/components/ui";
import { asApiError, createScene, health, submitTake, type Scene, type TakeResult } from "@/lib/api";
import { languageInfo, type Lang } from "@/lib/lines";
import type { Recording } from "@/lib/recorder";
import { clearBaseline, loadBaseline, type SavedBaseline } from "@/lib/storage";

type Phase = "language" | "mic-check" | "scene" | "analysing" | "results";

interface UiError {
  code: string;
  message: string;
  /** Which request failed: getting a scene, or scoring a take (or its cue). */
  context: "scene" | "take";
  /** Sending the same request again may work (busy, limit, network). */
  resendable: boolean;
}

const MIC_CHANGED =
  "It looks like you switched microphones. Read this line once so we can learn how the new mic sounds.";
const LANGUAGE_MISMATCH = "This scene is in a different language from your mic check. Pick a new scene.";

/** Errors where sending the same request again can work. */
function canResend(code: string): boolean {
  return ["BUSY", "LIMIT_REACHED", "NETWORK", "TIMEOUT", "BAD_RESPONSE", "UNKNOWN"].includes(code) || code.startsWith("HTTP_5");
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("language");
  const [language, setLanguage] = useState<Lang | null>(null);
  const [saved, setSaved] = useState<SavedBaseline | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [sceneLoading, setSceneLoading] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [result, setResult] = useState<TakeResult | null>(null);
  const [previous, setPrevious] = useState<TakeResult | null>(null);
  const [takeUrl, setTakeUrl] = useState<string | null>(null);
  /** Remounts the recorder for every new attempt. */
  const [attempt, setAttempt] = useState(0);

  const takeUrlRef = useRef<string | null>(null);
  const lastTakeRef = useRef<Recording | null>(null);
  const lastMoodRef = useRef<string | undefined>(undefined);
  const sceneReqRef = useRef(0);

  // Wake the server early: some free hosts sleep when idle.
  useEffect(() => {
    health().catch(() => {
      // Real errors show up on the first real request.
    });
  }, []);

  // Every step starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [phase]);

  const revokeTake = useCallback(() => {
    if (takeUrlRef.current) URL.revokeObjectURL(takeUrlRef.current);
    takeUrlRef.current = null;
  }, []);
  useEffect(() => revokeTake, [revokeTake]);

  const addWarnings = useCallback((list: string[]) => {
    if (list.length === 0) return;
    setWarnings((prev) => {
      const next = [...prev];
      for (const w of list) if (w && !next.includes(w)) next.push(w);
      return next;
    });
  }, []);
  const addWarning = useCallback((w: string) => addWarnings([w]), [addWarnings]);

  function chooseLanguage(l: Lang) {
    if (l !== language) {
      sceneReqRef.current += 1; // Drop any scene still loading in the old language.
      setScene(null);
      setSceneLoading(false);
      setResult(null);
      setPrevious(null);
      setError(null);
    }
    setLanguage(l);
    setWarnings([]);
    setMicNotice(null);
    const s = loadBaseline(l);
    setSaved(s);
    setPhase(s ? "scene" : "mic-check");
  }

  function micCheckDone(s: SavedBaseline, apiWarnings: string[]) {
    setSaved(s);
    setMicNotice(null);
    setPrevious(null); // A new baseline changes every dial, so the old take isn't comparable.
    setResult(null);
    addWarnings(apiWarnings);
    setPhase("scene");
  }

  function redoMicCheck() {
    setMicNotice(null);
    setWarnings([]);
    setError(null);
    setPhase("mic-check");
  }

  function micChanged() {
    setMicNotice(MIC_CHANGED);
    setError(null);
    setPhase("mic-check");
  }

  async function requestScene(mood: string | undefined) {
    if (!language) return;
    sceneReqRef.current += 1;
    const req = sceneReqRef.current;
    lastMoodRef.current = mood;
    setError(null);
    setSceneLoading(true);
    try {
      const s = await createScene(language, mood);
      if (req !== sceneReqRef.current) return;
      setScene(s);
      setPrevious(null);
      setResult(null);
      setAttempt((a) => a + 1);
    } catch (e) {
      if (req !== sceneReqRef.current) return;
      const err = asApiError(e);
      setError({ code: err.code, message: err.message, context: "scene", resendable: true });
    } finally {
      if (req === sceneReqRef.current) setSceneLoading(false);
    }
  }

  async function submit(take: Recording) {
    if (!scene || !saved || !language) return;
    if (saved.language !== scene.language) {
      setError({ code: "LANGUAGE_MISMATCH", message: LANGUAGE_MISMATCH, context: "take", resendable: false });
      return;
    }
    lastTakeRef.current = take;
    revokeTake();
    const url = URL.createObjectURL(take.blob);
    takeUrlRef.current = url;
    setTakeUrl(url);
    setError(null);
    setPhase("analysing");
    try {
      const res = await submitTake(take.blob, take.filename, scene.scene_id, saved.baseline);
      setResult(res);
      addWarnings(res.warnings);
      setPhase("results");
    } catch (e) {
      const err = asApiError(e);
      if (err.code === "NEW_MIC_CHECK") {
        clearBaseline(language);
        setSaved(null);
        setMicNotice(err.message);
        setPhase("mic-check");
        return;
      }
      setError({ code: err.code, message: err.message, context: "take", resendable: canResend(err.code) });
      setAttempt((a) => a + 1);
      setPhase("scene");
    }
  }

  function retryScene() {
    void requestScene(lastMoodRef.current);
  }

  function resendTake() {
    const take = lastTakeRef.current;
    if (take) void submit(take);
  }

  function retrySameScene() {
    setPrevious(result);
    setResult(null);
    setError(null);
    setWarnings([]);
    setAttempt((a) => a + 1);
    setPhase("scene");
  }

  function newScene() {
    sceneReqRef.current += 1;
    setScene(null);
    setSceneLoading(false);
    setPrevious(null);
    setResult(null);
    setError(null);
    setWarnings([]);
    setPhase("scene");
  }

  function sceneExpired(message: string) {
    setError({ code: "SCENE_EXPIRED", message, context: "take", resendable: false });
  }

  // SCENE_EXPIRED: only "New scene" makes sense, so the recorder is hidden.
  const sceneGone = error?.context === "take" && (error.code === "SCENE_EXPIRED" || error.code === "LANGUAGE_MISMATCH");

  const info = language ? languageInfo(language) : null;
  const showNav = phase === "scene" || phase === "results";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-4">
      <header className="flex items-center justify-between gap-3 py-4">
        <p className="flex min-w-0 items-center gap-2 whitespace-nowrap font-display text-base font-semibold text-ink sm:text-lg">
          <SpotlightIcon className="h-6 w-6 shrink-0 text-spot" />
          Voice Acting Coach
        </p>
        {info && phase !== "language" && phase !== "analysing" && (
          <button
            type="button"
            onClick={() => setPhase("language")}
            className={`${btnLink} shrink-0 gap-1.5 whitespace-nowrap rounded-full border border-stage-600 px-3 no-underline! hover:border-spot/70`}
            aria-label={`Language: ${info.name}. Change language`}
          >
            <span lang={info.htmlLang}>{info.native}</span>
            <span aria-hidden="true" className="text-xs text-muted">
              change
            </span>
          </button>
        )}
      </header>

      <main className="flex flex-1 flex-col gap-4 pb-6">
        <WarningBanner warnings={warnings} onDismiss={() => setWarnings([])} />

        {phase === "language" && <LanguagePicker current={language} onPick={chooseLanguage} />}

        {phase === "mic-check" && language && (
          <MicCheck
            key={language}
            language={language}
            notice={micNotice}
            onDone={micCheckDone}
            onWarning={addWarning}
            onChangeLanguage={() => setPhase("language")}
          />
        )}

        {phase === "scene" && language && !saved && (
          <section className="card flex flex-col gap-4 p-5">
            <ScreenHeading>First, a quick mic check.</ScreenHeading>
            <button type="button" onClick={redoMicCheck} className={btnPrimary}>
              Start the mic check
            </button>
          </section>
        )}

        {phase === "scene" && language && saved && (
          <>
            {error && (
              // What the banner offers depends on the code (BUILD.md §5 and the API contract).
              // NOT_ENOUGH_SPEECH / DIFFERENT_LINES get no button: the recorder right below is the retake.
              <ErrorBanner message={error.message}>
                {sceneGone && (
                  <BannerButton primary onClick={newScene}>
                    New scene
                  </BannerButton>
                )}
                {!sceneGone && error.context === "take" && error.resendable && (
                  <BannerButton primary onClick={resendTake}>
                    Try again
                  </BannerButton>
                )}
                {error.context === "scene" && (
                  <BannerButton primary onClick={retryScene}>
                    Try again
                  </BannerButton>
                )}
              </ErrorBanner>
            )}
            {scene ? (
              sceneGone ? (
                <SceneCard scene={scene} />
              ) : (
                <Recorder
                  key={`${scene.scene_id}:${attempt}`}
                  scene={scene}
                  saved={saved}
                  onTake={(t) => void submit(t)}
                  onMicChanged={micChanged}
                  onSceneExpired={sceneExpired}
                  onWarning={addWarning}
                />
              )
            ) : (
              <MoodPicker loading={sceneLoading} onPick={(m) => void requestScene(m)} />
            )}
          </>
        )}

        {phase === "analysing" && scene && (
          <section aria-labelledby="analysing-title" className="flex flex-col gap-4">
            <div className="card flex flex-col items-center gap-4 px-5 py-8 text-center" role="status">
              <Spinner className="h-10 w-10 text-spot" />
              <ScreenHeading id="analysing-title">Analysing your take…</ScreenHeading>
              <p className="text-muted">Timing your words and measuring your voice. This takes a few seconds.</p>
            </div>
            <SceneCard scene={scene} />
          </section>
        )}

        {phase === "results" && result && language && (
          <Results
            result={result}
            previous={previous}
            takeUrl={takeUrl}
            language={language}
            onRetry={retrySameScene}
            onNewScene={newScene}
          />
        )}

        {showNav && (
          <nav aria-label="More options" className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
            {phase === "scene" && scene && !sceneLoading && (
              <button type="button" onClick={newScene} className={btnLink}>
                New scene
              </button>
            )}
            <button type="button" onClick={redoMicCheck} className={btnLink}>
              Redo mic check
            </button>
          </nav>
        )}
      </main>

      <footer className="border-t border-white/5 py-5 text-xs leading-relaxed text-muted">
        Scenes and tips by Sarvam 105B · word timing by Saaras v4 · the other character&apos;s voice by Bulbul v4.
        Scores are measured from your voice, never written by an LLM.
      </footer>
    </div>
  );
}
