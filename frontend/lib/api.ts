/** Typed client for the FastAPI backend (BUILD.md §5). */

import type { Lang } from "./lines";

const BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export const NETWORK_MESSAGE = "Can't reach the server. Check your connection and try again.";
export const TIMEOUT_MESSAGE = "The server is taking too long to answer. Try again in a moment.";

/** Opaque: produced by /api/mic-check, sent back as-is with every take. */
export type Baseline = Record<string, unknown>;

export interface MicCheckResponse {
  baseline: Baseline;
  warnings: string[];
}

export interface Scene {
  scene_id: string;
  language: Lang;
  title: string;
  setup: string;
  character: string;
  partner_line: string;
  dialogue: string;
}

export const BAR_KEYS = ["pitch", "pace", "pauses", "loudness", "strength", "emotion"] as const;
export type BarKey = (typeof BAR_KEYS)[number];
export type Side = "ok" | "too_low" | "too_high";

export interface Bar {
  got: number;
  of: number;
  side: Side;
  missed_word?: string | null;
}

export interface Word {
  text: string;
  start: number | null;
  end: number | null;
}

export interface TakeResult {
  score_name: string;
  total: number;
  flat: boolean;
  style: string;
  bars: Partial<Record<BarKey, Bar>>;
  praise: string;
  tips: string[];
  words: Word[];
  better_take: string | null;
  warnings: string[];
}

export interface Health {
  ok: boolean;
  emotion_model: boolean;
}

/** Codes the backend sends, plus NETWORK / TIMEOUT / HTTP_<status> made up on this side. */
export type ErrorCode =
  | "NOT_ENOUGH_SPEECH"
  | "DIFFERENT_LINES"
  | "SCENE_EXPIRED"
  | "BUSY"
  | "LIMIT_REACHED"
  | "NEW_MIC_CHECK"
  | "NETWORK"
  | "TIMEOUT"
  | (string & {});

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

/** Turn anything thrown into an ApiError whose message is safe to show the user. */
export function asApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError("UNKNOWN", 0, "Something went wrong. Try again.");
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isStr) : []);

const FALLBACK_BY_STATUS: Record<number, [ErrorCode, string]> = {
  413: ["TOO_LARGE", "That recording is too big. Keep your take under 25 seconds."],
  429: ["LIMIT_REACHED", "You've reached the limit for now. Come back in an hour."],
  503: ["BUSY", "Our voice service is busy. Try again in a moment."],
};

async function toApiError(res: Response): Promise<ApiError> {
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON (proxy error page etc.). Fall through to the status-based message.
  }
  // Contract shape is top-level {error, message}; also accept FastAPI's {detail: {error, message}}.
  const body = isObj(data) && isObj(data.detail) ? data.detail : data;
  if (isObj(body) && isStr(body.error) && isStr(body.message) && body.message.trim()) {
    return new ApiError(body.error, res.status, body.message);
  }
  const fallback = FALLBACK_BY_STATUS[res.status];
  if (fallback) return new ApiError(fallback[0], res.status, fallback[1]);
  return new ApiError(`HTTP_${res.status}`, res.status, `Something went wrong on our side (error ${res.status}). Try again.`);
}

async function request<T>(path: string, init: RequestInit, timeoutMs: number, read: (r: Response) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, { ...init, signal: ctrl.signal });
    if (!res.ok) throw await toApiError(res);
    return await read(res);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (ctrl.signal.aborted) throw new ApiError("TIMEOUT", 0, TIMEOUT_MESSAGE);
    throw new ApiError("NETWORK", 0, NETWORK_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

const json = (r: Response) => r.json() as Promise<unknown>;

function badResponse(): ApiError {
  return new ApiError("BAD_RESPONSE", 0, "The server sent an answer we couldn't read. Try again.");
}

function audioForm(audio: Blob, filename: string, fields: Record<string, string>): FormData {
  const form = new FormData();
  form.append("audio", audio, filename);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return form;
}

export async function micCheck(audio: Blob, filename: string, language: Lang): Promise<MicCheckResponse> {
  const data = await request("/api/mic-check", { method: "POST", body: audioForm(audio, filename, { language }) }, 60_000, json);
  if (!isObj(data) || !isObj(data.baseline)) throw badResponse();
  return { baseline: data.baseline, warnings: strings(data.warnings) };
}

export async function createScene(language: Lang, mood?: string): Promise<Scene> {
  const body: { language: Lang; mood?: string } = { language };
  const m = mood?.trim();
  if (m) body.mood = m;
  const data = await request(
    "/api/scenes",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    90_000,
    json,
  );
  if (!isObj(data) || !isStr(data.scene_id) || !isStr(data.dialogue)) throw badResponse();
  return {
    scene_id: data.scene_id,
    language: (isStr(data.language) ? data.language : language) as Lang,
    title: isStr(data.title) ? data.title : "",
    setup: isStr(data.setup) ? data.setup : "",
    character: isStr(data.character) ? data.character : "",
    partner_line: isStr(data.partner_line) ? data.partner_line : "",
    dialogue: data.dialogue,
  };
}

export function fetchCue(sceneId: string): Promise<Blob> {
  return request(`/api/scenes/${encodeURIComponent(sceneId)}/cue`, { method: "GET" }, 45_000, (r) => r.blob());
}

/** The cue for the current scene only, fetched once and reused on retries. A failed fetch isn't cached. */
let cueCache: { sceneId: string; blob: Promise<Blob> } | null = null;

export function getCue(sceneId: string): Promise<Blob> {
  if (cueCache?.sceneId === sceneId) return cueCache.blob;
  const blob = fetchCue(sceneId);
  const entry = { sceneId, blob };
  cueCache = entry;
  blob.catch(() => {
    if (cueCache === entry) cueCache = null;
  });
  return blob;
}

function readBars(v: unknown): TakeResult["bars"] {
  const bars: TakeResult["bars"] = {};
  if (!isObj(v)) return bars;
  for (const k of BAR_KEYS) {
    const b = v[k];
    if (!isObj(b) || typeof b.got !== "number" || typeof b.of !== "number") continue;
    const side: Side = b.side === "too_low" || b.side === "too_high" ? b.side : "ok";
    bars[k] = { got: b.got, of: b.of, side, missed_word: isStr(b.missed_word) ? b.missed_word : null };
  }
  return bars;
}

function readWords(v: unknown): Word[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).map((w) => ({
    text: isStr(w.text) ? w.text : "",
    start: typeof w.start === "number" ? w.start : null,
    end: typeof w.end === "number" ? w.end : null,
  }));
}

export async function submitTake(audio: Blob, filename: string, sceneId: string, baseline: Baseline): Promise<TakeResult> {
  const form = audioForm(audio, filename, { scene_id: sceneId, baseline: JSON.stringify(baseline) });
  const data = await request("/api/takes", { method: "POST", body: form }, 120_000, json);
  if (!isObj(data) || typeof data.total !== "number") throw badResponse();
  return {
    score_name: isStr(data.score_name) ? data.score_name : "Score",
    total: data.total,
    flat: data.flat === true,
    style: isStr(data.style) ? data.style : "",
    bars: readBars(data.bars),
    praise: isStr(data.praise) ? data.praise : "",
    tips: strings(data.tips),
    words: readWords(data.words),
    better_take: isStr(data.better_take) && data.better_take ? data.better_take : null,
    warnings: strings(data.warnings),
  };
}

export async function health(): Promise<Health> {
  const data = await request("/api/health", { method: "GET" }, 15_000, json);
  if (!isObj(data)) throw badResponse();
  return { ok: data.ok === true, emotion_model: data.emotion_model === true };
}
