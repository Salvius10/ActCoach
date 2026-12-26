/**
 * Baseline per language in localStorage, together with the mic's deviceId (BUILD.md §9).
 * Every call is wrapped in try/catch: storage can be missing, full or blocked (private mode, iframes).
 */

import type { Baseline } from "./api";
import { isLang, type Lang } from "./lines";

const PREFIX = "voice-acting-coach:v1:";
const baselineKey = (lang: Lang) => `${PREFIX}baseline:${lang}`;

export interface SavedBaseline {
  language: Lang;
  deviceId: string;
  baseline: Baseline;
  savedAt: number;
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing useful to do.
  }
}

export function loadBaseline(lang: Lang): SavedBaseline | null {
  const v = read(baselineKey(lang));
  if (typeof v !== "object" || v === null) return null;
  const r = v as Partial<SavedBaseline>;
  if (r.language !== lang || !isLang(r.language)) return null;
  if (typeof r.baseline !== "object" || r.baseline === null || Array.isArray(r.baseline)) return null;
  return {
    language: r.language,
    deviceId: typeof r.deviceId === "string" ? r.deviceId : "",
    baseline: r.baseline,
    savedAt: typeof r.savedAt === "number" ? r.savedAt : 0,
  };
}

/** Returns false when storage is unavailable; the baseline then lives only for this visit. */
export function saveBaseline(record: SavedBaseline): boolean {
  return write(baselineKey(record.language), record);
}

export function clearBaseline(lang: Lang): void {
  remove(baselineKey(lang));
}

/** Same mic as the mic check? Some browsers report no deviceId; then we can't tell, so don't nag. */
export function sameMic(saved: SavedBaseline, deviceId: string): boolean {
  return !saved.deviceId || !deviceId || saved.deviceId === deviceId;
}
