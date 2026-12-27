"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_MISMATCH_MESSAGE,
  MIC_CHANGED_MESSAGE,
  RESENDABLE_ERROR_CODES,
} from "@/constants";
import {
  asApiError,
  checkHealth,
  clearBaseline,
  createScene,
  loadBaseline,
  submitTake,
} from "@/services";
import type {
  AppPhase,
  LanguageCode,
  RecordingFile,
  SavedBaseline,
  Scene,
  TakeResult,
  UiError,
} from "@/types";
import { isResendableError } from "@/utils";

const subscribeHydration = () => () => undefined;

export function useSessionFlow() {
  const isHydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const [phase, setPhase] = useState<AppPhase>("home");
  const [language, setLanguage] = useState<LanguageCode>(DEFAULT_LANGUAGE);
  const [baselineOverrides, setBaselineOverrides] = useState<
    Partial<Record<LanguageCode, SavedBaseline | null>>
  >({});
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [sceneLoading, setSceneLoading] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [result, setResult] = useState<TakeResult | null>(null);
  const [previousResult, setPreviousResult] = useState<TakeResult | null>(null);
  const [takeUrl, setTakeUrl] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [takeNumber, setTakeNumber] = useState(1);

  const savedBaseline =
    language in baselineOverrides
      ? (baselineOverrides[language] ?? null)
      : isHydrated
        ? loadBaseline(language)
        : null;

  const setSavedBaselineFor = useCallback(
    (targetLanguage: LanguageCode, value: SavedBaseline | null) => {
      setBaselineOverrides((prev) => ({ ...prev, [targetLanguage]: value }));
    },
    [],
  );

  const takeUrlRef = useRef<string | null>(null);
  const lastTakeRef = useRef<RecordingFile | null>(null);
  const lastMoodRef = useRef<string | undefined>(undefined);
  const pendingMoodRef = useRef<{ active: boolean; mood?: string }>({ active: false });
  const sceneRequestRef = useRef(0);

  useEffect(() => {
    checkHealth().catch(() => undefined);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [phase]);

  const revokeTakeUrl = useCallback(() => {
    if (takeUrlRef.current) {
      URL.revokeObjectURL(takeUrlRef.current);
      takeUrlRef.current = null;
    }
  }, []);

  useEffect(() => revokeTakeUrl, [revokeTakeUrl]);

  const addWarnings = useCallback((list: string[]) => {
    if (list.length === 0) return;
    setWarnings((prev) => {
      const next = [...prev];
      for (const item of list) {
        if (item && !next.includes(item)) next.push(item);
      }
      return next;
    });
  }, []);

  const addWarning = useCallback((message: string) => addWarnings([message]), [addWarnings]);

  const dismissWarnings = useCallback(() => setWarnings([]), []);

  const requestScene = useCallback(async (targetLanguage: LanguageCode, mood?: string) => {
    sceneRequestRef.current += 1;
    const requestId = sceneRequestRef.current;
    lastMoodRef.current = mood;
    setError(null);
    setSceneLoading(true);
    setPhase("scene");
    try {
      const created = await createScene(targetLanguage, mood);
      if (requestId !== sceneRequestRef.current) return;
      setScene(created);
      setPreviousResult(null);
      setResult(null);
      setTakeNumber(1);
      setAttempt((value) => value + 1);
    } catch (err) {
      if (requestId !== sceneRequestRef.current) return;
      const apiError = asApiError(err);
      setError({
        code: apiError.code,
        message: apiError.message,
        context: "scene",
        resendable: true,
      });
    } finally {
      if (requestId === sceneRequestRef.current) setSceneLoading(false);
    }
  }, []);

  const selectLanguage = useCallback(
    (nextLanguage: LanguageCode) => {
      if (nextLanguage !== language) {
        sceneRequestRef.current += 1;
        setScene(null);
        setSceneLoading(false);
        setResult(null);
        setPreviousResult(null);
        setError(null);
      }
      setLanguage(nextLanguage);
      setWarnings([]);
      setMicNotice(null);
      setSavedBaselineFor(nextLanguage, loadBaseline(nextLanguage));
    },
    [language, setSavedBaselineFor],
  );

  const startFromHome = useCallback(
    (mood?: string) => {
      setError(null);
      setWarnings([]);
      const existing = loadBaseline(language);
      setSavedBaselineFor(language, existing);
      if (!existing) {
        pendingMoodRef.current = { active: true, mood };
        setMicNotice(null);
        setPhase("mic-check");
        return;
      }
      pendingMoodRef.current = { active: false };
      void requestScene(language, mood);
    },
    [language, requestScene, setSavedBaselineFor],
  );

  const openMicCheck = useCallback(() => {
    pendingMoodRef.current = { active: false };
    setMicNotice(null);
    setWarnings([]);
    setError(null);
    setPhase("mic-check");
  }, []);

  const handleMicCheckDone = useCallback(
    (saved: SavedBaseline, apiWarnings: string[]) => {
      setSavedBaselineFor(saved.language, saved);
      setMicNotice(null);
      setPreviousResult(null);
      setResult(null);
      addWarnings(apiWarnings);
      const pending = pendingMoodRef.current;
      pendingMoodRef.current = { active: false };
      if (pending.active) {
        void requestScene(saved.language, pending.mood);
      } else {
        setPhase("home");
      }
    },
    [addWarnings, requestScene, setSavedBaselineFor],
  );

  const handleMicChanged = useCallback(() => {
    pendingMoodRef.current = { active: false };
    setMicNotice(MIC_CHANGED_MESSAGE);
    setError(null);
    setPhase("mic-check");
  }, []);

  const submitRecording = useCallback(
    async (recording: RecordingFile) => {
      if (!scene || !savedBaseline) return;
      if (savedBaseline.language !== scene.language) {
        setError({
          code: "LANGUAGE_MISMATCH",
          message: LANGUAGE_MISMATCH_MESSAGE,
          context: "take",
          resendable: false,
        });
        return;
      }
      lastTakeRef.current = recording;
      revokeTakeUrl();
      const url = URL.createObjectURL(recording.blob);
      takeUrlRef.current = url;
      setTakeUrl(url);
      setError(null);
      setPhase("analysing");
      try {
        const takeResult = await submitTake(
          recording.blob,
          recording.filename,
          scene.scene_id,
          savedBaseline.baseline,
        );
        setResult(takeResult);
        addWarnings(takeResult.warnings);
        setPhase("results");
      } catch (err) {
        const apiError = asApiError(err);
        if (apiError.code === "NEW_MIC_CHECK") {
          clearBaseline(language);
          setSavedBaselineFor(language, null);
          setMicNotice(apiError.message);
          setPhase("mic-check");
          return;
        }
        setError({
          code: apiError.code,
          message: apiError.message,
          context: "take",
          resendable: isResendableError(apiError.code, RESENDABLE_ERROR_CODES),
        });
        setAttempt((value) => value + 1);
        setPhase("scene");
      }
    },
    [addWarnings, language, revokeTakeUrl, savedBaseline, scene, setSavedBaselineFor],
  );

  const retryScene = useCallback(() => {
    void requestScene(language, lastMoodRef.current);
  }, [language, requestScene]);

  const resendTake = useCallback(() => {
    const take = lastTakeRef.current;
    if (take) void submitRecording(take);
  }, [submitRecording]);

  const retrySameScene = useCallback(() => {
    setTakeNumber((value) => value + 1);
    setPreviousResult(result);
    setResult(null);
    setError(null);
    setWarnings([]);
    setAttempt((value) => value + 1);
    setPhase("scene");
  }, [result]);

  const goHome = useCallback(() => {
    sceneRequestRef.current += 1;
    pendingMoodRef.current = { active: false };
    setScene(null);
    setSceneLoading(false);
    setPreviousResult(null);
    setResult(null);
    setError(null);
    setWarnings([]);
    setPhase("home");
  }, []);

  const handleSceneExpired = useCallback((message: string) => {
    setError({ code: "SCENE_EXPIRED", message, context: "take", resendable: false });
  }, []);

  return {
    phase,
    language,
    savedBaseline,
    micNotice,
    scene,
    sceneLoading,
    error,
    warnings,
    result,
    previousResult,
    takeUrl,
    attempt,
    takeNumber,
    selectLanguage,
    startFromHome,
    openMicCheck,
    handleMicCheckDone,
    handleMicChanged,
    submitRecording,
    retryScene,
    resendTake,
    retrySameScene,
    goHome,
    handleSceneExpired,
    addWarning,
    dismissWarnings,
  };
}
