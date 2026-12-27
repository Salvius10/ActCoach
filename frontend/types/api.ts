import type { MicBaseline } from "./mic";

export type ApiErrorCode =
  | "NOT_ENOUGH_SPEECH"
  | "DIFFERENT_LINES"
  | "SCENE_EXPIRED"
  | "BUSY"
  | "LIMIT_REACHED"
  | "NEW_MIC_CHECK"
  | "NETWORK"
  | "TIMEOUT"
  | (string & {});

export interface MicCheckResponse {
  baseline: MicBaseline;
  warnings: string[];
}

export interface HealthResponse {
  ok: boolean;
  emotion_model: boolean;
}

export interface UiError {
  code: ApiErrorCode;
  message: string;
  context: "scene" | "take";
  resendable: boolean;
}

export type AppPhase = "home" | "mic-check" | "scene" | "analysing" | "results";
