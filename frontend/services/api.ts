import {
  FALLBACK_API_ERRORS,
  NETWORK_ERROR_MESSAGE,
  TIMEOUT_ERROR_MESSAGE,
} from "@/constants";
import { SCORE_BAR_KEYS } from "@/types";
import type {
  ApiErrorCode,
  HealthResponse,
  LanguageCode,
  MicBaseline,
  MicCheckResponse,
  Scene,
  ScoreBar,
  ScoreSide,
  SpokenWord,
  TakeResult,
} from "@/types";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(
  /\/+$/,
  "",
);

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError("UNKNOWN", 0, "Something went wrong. Try again.");
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";

const readStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter(isString) : [];

function createBadResponseError(): ApiError {
  return new ApiError("BAD_RESPONSE", 0, "The server sent an answer we couldn't read. Try again.");
}

async function parseApiError(response: Response): Promise<ApiError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const body = isRecord(payload) && isRecord(payload.detail) ? payload.detail : payload;
  if (isRecord(body) && isString(body.error) && isString(body.message) && body.message.trim()) {
    return new ApiError(body.error, response.status, body.message);
  }
  const fallback = FALLBACK_API_ERRORS[response.status];
  if (fallback) {
    return new ApiError(fallback.code, response.status, fallback.message);
  }
  return new ApiError(
    `HTTP_${response.status}`,
    response.status,
    `Something went wrong on our side (error ${response.status}). Try again.`,
  );
}

async function sendRequest<T>(
  path: string,
  init: RequestInit,
  timeoutMs: number,
  parse: (response: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(API_BASE_URL + path, { ...init, signal: controller.signal });
    if (!response.ok) throw await parseApiError(response);
    return await parse(response);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) {
      throw new ApiError("TIMEOUT", 0, TIMEOUT_ERROR_MESSAGE);
    }
    throw new ApiError("NETWORK", 0, NETWORK_ERROR_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
}

const readJson = (response: Response) => response.json() as Promise<unknown>;

function createAudioForm(audio: Blob, filename: string, fields: Record<string, string>): FormData {
  const form = new FormData();
  form.append("audio", audio, filename);
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  return form;
}

function parseScoreBars(value: unknown): TakeResult["bars"] {
  const bars: TakeResult["bars"] = {};
  if (!isRecord(value)) return bars;
  for (const key of SCORE_BAR_KEYS) {
    const entry = value[key];
    if (!isRecord(entry) || typeof entry.got !== "number" || typeof entry.of !== "number") {
      continue;
    }
    const side: ScoreSide =
      entry.side === "too_low" || entry.side === "too_high" ? entry.side : "ok";
    const parsedBar: ScoreBar = {
      got: entry.got,
      of: entry.of,
      side,
      missed_word: isString(entry.missed_word) ? entry.missed_word : null,
    };
    bars[key] = parsedBar;
  }
  return bars;
}

function parseWords(value: unknown): SpokenWord[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((word) => ({
    text: isString(word.text) ? word.text : "",
    start: typeof word.start === "number" ? word.start : null,
    end: typeof word.end === "number" ? word.end : null,
  }));
}

let cachedCue: { sceneId: string; blob: Promise<Blob> } | null = null;

export async function submitMicCheck(
  audio: Blob,
  filename: string,
  language: LanguageCode,
): Promise<MicCheckResponse> {
  const data = await sendRequest(
    "/api/mic-check",
    { method: "POST", body: createAudioForm(audio, filename, { language }) },
    60_000,
    readJson,
  );
  if (!isRecord(data) || !isRecord(data.baseline)) throw createBadResponseError();
  return { baseline: data.baseline, warnings: readStrings(data.warnings) };
}

export async function createScene(language: LanguageCode, mood?: string): Promise<Scene> {
  const body: { language: LanguageCode; mood?: string } = { language };
  const trimmedMood = mood?.trim();
  if (trimmedMood) body.mood = trimmedMood;
  const data = await sendRequest(
    "/api/scenes",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    90_000,
    readJson,
  );
  if (!isRecord(data) || !isString(data.scene_id) || !isString(data.dialogue)) {
    throw createBadResponseError();
  }
  return {
    scene_id: data.scene_id,
    language: (isString(data.language) ? data.language : language) as LanguageCode,
    title: isString(data.title) ? data.title : "",
    setup: isString(data.setup) ? data.setup : "",
    character: isString(data.character) ? data.character : "",
    partner_line: isString(data.partner_line) ? data.partner_line : "",
    dialogue: data.dialogue,
  };
}

export function fetchSceneCue(sceneId: string): Promise<Blob> {
  return sendRequest(
    `/api/scenes/${encodeURIComponent(sceneId)}/cue`,
    { method: "GET" },
    45_000,
    (response) => response.blob(),
  );
}

export function getSceneCue(sceneId: string): Promise<Blob> {
  if (cachedCue?.sceneId === sceneId) return cachedCue.blob;
  const blob = fetchSceneCue(sceneId);
  const entry = { sceneId, blob };
  cachedCue = entry;
  blob.catch(() => {
    if (cachedCue === entry) cachedCue = null;
  });
  return blob;
}

export async function submitTake(
  audio: Blob,
  filename: string,
  sceneId: string,
  baseline: MicBaseline,
): Promise<TakeResult> {
  const data = await sendRequest(
    "/api/takes",
    {
      method: "POST",
      body: createAudioForm(audio, filename, {
        scene_id: sceneId,
        baseline: JSON.stringify(baseline),
      }),
    },
    120_000,
    readJson,
  );
  if (!isRecord(data) || typeof data.total !== "number") throw createBadResponseError();
  return {
    score_name: isString(data.score_name) ? data.score_name : "Score",
    total: data.total,
    flat: data.flat === true,
    style: isString(data.style) ? data.style : "",
    bars: parseScoreBars(data.bars),
    praise: isString(data.praise) ? data.praise : "",
    tips: readStrings(data.tips),
    words: parseWords(data.words),
    better_take: isString(data.better_take) && data.better_take ? data.better_take : null,
    warnings: readStrings(data.warnings),
  };
}

export async function checkHealth(): Promise<HealthResponse> {
  const data = await sendRequest("/api/health", { method: "GET" }, 15_000, readJson);
  if (!isRecord(data)) throw createBadResponseError();
  return { ok: data.ok === true, emotion_model: data.emotion_model === true };
}
