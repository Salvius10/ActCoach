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
import { Leader, ScreenHeading, SpotlightIcon, btnLink, btnPrimary, stagger } from "@/components/ui";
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
  return (
    ["BUSY", "LIMIT_REACHED", "NETWORK", "TIMEOUT", "BAD_RESPONSE", "UNKNOWN"].includes(code) ||
    code.startsWith("HTTP_5")
  );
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
  /** Take number on the current scene, for the slate ("Take 02"). */
  const [takeNo, setTakeNo] = useState(1);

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
      setTakeNo(1);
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
    setTakeNo((t) => t + 1);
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
  const pad = (n: number) => String(n).padStart(2, "0");
  const slate =
    phase === "language"
      ? "The audition"
      : phase === "mic-check"
        ? "Sound check"
        : phase === "analysing"
          ? "Developing"
          : phase === "results"
            ? `Dailies · Take ${pad(takeNo)}`
            : scene
              ? `On set · Take ${pad(takeNo)}`
              : "Casting";

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Viewfinder HUD: full-bleed so its fade has no edges on wide screens; content stays on the column. */}
      <header className="sticky top-0 z-30 bg-[linear-gradient(180deg,var(--color-void)_0%,rgb(5_4_5/0.92)_60%,transparent_100%)] pt-[max(0.9rem,env(safe-area-inset-top))] pb-5">
        <div className="mx-auto flex w-full max-w-xl lg:max-w-6xl lg:px-10 items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.04] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)]">
              <SpotlightIcon className="h-5 w-5 text-spot" />
            </span>
            <div className="min-w-0 leading-none">
              <p className="truncate font-display text-[1.2rem] leading-none text-ink">Voice Acting Coach</p>
              <p key={slate} aria-live="polite" className="kicker reveal mt-1 truncate text-spot">
                {slate}
              </p>
            </div>
          </div>
          {info && phase !== "language" && phase !== "analysing" && (
            <button
              type="button"
              onClick={() => setPhase("language")}
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-white/[0.04] px-3.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)] transition-[background-color,transform] duration-150 hover:bg-white/[0.08] active:scale-[0.96]"
              aria-label={`Language: ${info.name}. Change language`}
            >
              <span lang={info.htmlLang} className="text-sm text-ink">
                {info.native}
              </span>
              <span aria-hidden="true" className="kicker text-muted">
                Change
              </span>
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-xl lg:max-w-6xl lg:px-10 flex-1 flex-col px-4">
        <main className="flex flex-1 flex-col gap-5 pb-8 lg:gap-8 lg:pt-6">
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
            <section className="panel reveal flex flex-col gap-5 p-6">
              <p className="kicker text-spot">Before the first take</p>
              <ScreenHeading className="font-display text-[2.4rem] leading-[1.02] text-ink">
                First, a quick sound check.
              </ScreenHeading>
              <button type="button" onClick={redoMicCheck} className={btnPrimary}>
                Start the sound check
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
                  <SceneCard scene={scene} take={takeNo} />
                ) : (
                  <Recorder
                    key={`${scene.scene_id}:${attempt}`}
                    scene={scene}
                    saved={saved}
                    take={takeNo}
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
            <section
              aria-labelledby="analysing-title"
              className="flex flex-1 flex-col items-center justify-center gap-7 py-10 text-center"
              role="status"
            >
              <div className="reveal">
                <Leader size={176} />
              </div>
              <div className="flex flex-col items-center gap-4">
                <p className="kicker reveal text-spot" style={stagger(1)}>
                  Take {pad(takeNo)} · in the lab
                </p>
                <ScreenHeading
                  id="analysing-title"
                  className="reveal font-display text-[2.8rem] leading-[1] text-ink sm:text-6xl lg:text-8xl"
                  style={stagger(2)}
                >
                  Developing <em className="text-tungsten pr-[0.08em]">your take</em>
                </ScreenHeading>
                <ol className="mt-1 flex flex-col items-center gap-2.5">
                  {["Timing your words", "Measuring your voice", "Writing the director's notes"].map((step, i) => (
                    <li
                      key={step}
                      className="kicker reveal flex items-center gap-2.5 text-muted"
                      style={stagger(0, 500 + i * 700)}
                    >
                      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-spot" />
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}

          {phase === "results" && result && language && (
            <Results
              result={result}
              previous={previous}
              takeUrl={takeUrl}
              language={language}
              take={takeNo}
              onRetry={retrySameScene}
              onNewScene={newScene}
            />
          )}

          {showNav && (
            <nav aria-label="More options" className="flex flex-wrap justify-center gap-x-5 gap-y-1 pt-1">
              {phase === "scene" && scene && !sceneLoading && (
                <button type="button" onClick={newScene} className={btnLink}>
                  New scene
                </button>
              )}
              <button type="button" onClick={redoMicCheck} className={btnLink}>
                Redo sound check
              </button>
            </nav>
          )}
        </main>

        {/* End credits */}
        <footer className="flex flex-col items-center gap-3 pt-6 pb-8 text-center lg:mt-10 lg:flex-row lg:justify-between lg:gap-10 lg:pt-8 lg:pb-10 lg:text-left lg:shadow-[inset_0_1px_0_rgb(255_255_255/0.07)]">
          <span aria-hidden="true" className="h-px w-16 bg-linear-to-r from-transparent via-white/25 to-transparent lg:hidden" />
          <dl className="grid grid-cols-3 gap-4 lg:gap-12">
            {[
              ["Scenes & notes", "Sarvam 105B"],
              ["Word timing", "Saaras v4"],
              ["Their voice", "Bulbul v4"],
            ].map(([role, who]) => (
              <div key={role} className="flex flex-col gap-1">
                <dt className="kicker text-[0.6rem] text-muted">{role}</dt>
                <dd className="font-display text-base leading-none text-ink/90">{who}</dd>
              </div>
            ))}
          </dl>
          <p className="max-w-xs text-xs leading-relaxed text-muted lg:order-first lg:max-w-sm lg:text-sm">
            Scores are measured from your voice, never written by an LLM.
          </p>
        </footer>
      </div>
    </div>
  );
}
