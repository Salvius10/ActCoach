import { STORAGE_PREFIX, isLanguageCode } from "@/constants";
import type { LanguageCode, SavedBaseline } from "@/types";

const getBaselineKey = (language: LanguageCode) => `${STORAGE_PREFIX}baseline:${language}`;

function readStorage(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

export function loadBaseline(language: LanguageCode): SavedBaseline | null {
  const value = readStorage(getBaselineKey(language));
  if (typeof value !== "object" || value === null) return null;
  const record = value as Partial<SavedBaseline>;
  if (record.language !== language || !isLanguageCode(record.language)) return null;
  if (
    typeof record.baseline !== "object" ||
    record.baseline === null ||
    Array.isArray(record.baseline)
  ) {
    return null;
  }
  return {
    language: record.language,
    deviceId: typeof record.deviceId === "string" ? record.deviceId : "",
    baseline: record.baseline,
    savedAt: typeof record.savedAt === "number" ? record.savedAt : 0,
  };
}

export function saveBaseline(record: SavedBaseline): boolean {
  return writeStorage(getBaselineKey(record.language), record);
}

export function clearBaseline(language: LanguageCode): void {
  removeStorage(getBaselineKey(language));
}

export function isSameMic(saved: SavedBaseline, deviceId: string): boolean {
  return !saved.deviceId || !deviceId || saved.deviceId === deviceId;
}
