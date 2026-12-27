import type { LanguageCode } from "./language";

export type MicBaseline = Record<string, unknown>;

export interface SavedBaseline {
  language: LanguageCode;
  deviceId: string;
  baseline: MicBaseline;
  savedAt: number;
}

export type MicErrorCode =
  | "insecure"
  | "unsupported"
  | "denied"
  | "not-found"
  | "in-use"
  | "empty"
  | "cancelled"
  | "unknown";

export type MicStatus = "idle" | "opening" | "ready" | "recording";

export interface MicInfo {
  deviceId: string;
  autoGain: boolean;
}

export interface RecordingFile {
  blob: Blob;
  mimeType: string;
  filename: string;
  seconds: number;
}
