import type { ApiErrorCode, MicErrorCode, ScoreBarKey, ScoreSide } from "@/types";

export const MAX_RECORDING_SECONDS = 25;
export const MIN_STOP_DELAY_MS = 800;
export const STORAGE_PREFIX = "voice-acting-coach:v1:";

export const APP_COPY = {
  brand: "ActCoach",
  metaTitle: "ActCoach — Voice Acting Coach",
  metaDescription:
    "Get a short scene, hear the other character, act your line, and get instant voice feedback.",
  homeTitleLineOne: "Practice any",
  homeTitleLineTwo: "scene.",
  homeSubtitle:
    "Pick a mood or describe one. Hear the cue, act your line, and see how your voice carried it.",
  promptPlaceholder: "A nervous job interview...",
  promptButton: "Start scene",
  promptButtonBusy: "Creating...",
  quickMoodsLabel: "Or start with a mood",
  micCheckReady: "Mic ready",
  micCheckNeeded: "Mic check",
  languageLabel: "Language",
  homeFootnote: "English, Tamil, and Hindi supported.",
  analysingTitle: "Scoring your take",
  analysingSubtitle: "Measuring timing, pitch, pace, and expression.",
  sceneLoadingTitle: "Writing your scene",
  sceneLoadingSubtitle: "This usually takes a few seconds.",
  backHome: "Back to home",
  newScene: "New scene",
  redoMicCheck: "Redo mic check",
  tryAgain: "Try again",
  dismiss: "Dismiss",
} as const;

export const PRIVACY_NOTE =
  "Your recording is sent to Sarvam to time the words, and we delete our copy after scoring.";

export const AUTO_GAIN_WARNING =
  "Your browser is adjusting the volume, so loudness may be less accurate.";

export const NETWORK_ERROR_MESSAGE =
  "Can't reach the server. Check your connection and try again.";

export const TIMEOUT_ERROR_MESSAGE =
  "The server is taking too long to answer. Try again in a moment.";

export const MIC_CHANGED_MESSAGE =
  "It looks like you switched microphones. Read this line once so we can learn how the new mic sounds.";

export const LANGUAGE_MISMATCH_MESSAGE =
  "This scene is in a different language from your mic check. Pick a new scene.";

export const FALLBACK_API_ERRORS: Record<number, { code: ApiErrorCode; message: string }> = {
  413: {
    code: "TOO_LARGE",
    message: "That recording is too big. Keep your take under 25 seconds.",
  },
  429: {
    code: "LIMIT_REACHED",
    message: "You've reached the limit for now. Come back in an hour.",
  },
  503: {
    code: "BUSY",
    message: "Our voice service is busy. Try again in a moment.",
  },
};

export const MIC_ERROR_MESSAGES: Record<MicErrorCode, string> = {
  insecure:
    "The microphone only works on a secure (https) page or on localhost. Open the app from its https link.",
  unsupported: "This browser can't record audio. Try the latest Chrome, Safari or Firefox.",
  denied:
    "We need your microphone to hear you. Allow mic access for this site in your browser settings, then try again.",
  "not-found":
    "We couldn't find a microphone. Connect one or check your device settings, then try again.",
  "in-use": "Your microphone is being used by another app. Close it and try again.",
  empty: "Nothing was recorded. Try again.",
  cancelled: "Recording was cancelled.",
  unknown: "We couldn't start your microphone. Try again.",
};

export const RESENDABLE_ERROR_CODES = new Set<string>([
  "BUSY",
  "LIMIT_REACHED",
  "NETWORK",
  "TIMEOUT",
  "BAD_RESPONSE",
  "UNKNOWN",
]);

export const SCORE_BAR_LABELS: Record<ScoreBarKey, string> = {
  pitch: "Pitch",
  pace: "Pace",
  pauses: "Pauses",
  loudness: "Loudness",
  strength: "Strength",
  emotion: "Emotion",
};

export const SCORE_SIDE_LABELS: Record<ScoreBarKey, Record<ScoreSide, string>> = {
  pitch: { ok: "on target", too_low: "too low", too_high: "too high" },
  pace: { ok: "on target", too_low: "a bit slow", too_high: "a bit fast" },
  pauses: { ok: "on target", too_low: "too few", too_high: "too many" },
  loudness: { ok: "on target", too_low: "too soft", too_high: "too loud" },
  strength: { ok: "on target", too_low: "needs more force", too_high: "too forceful" },
  emotion: {
    ok: "feeling comes through",
    too_low: "feeling unclear",
    too_high: "feeling unclear",
  },
};
