export const SCORE_BAR_KEYS = [
  "pitch",
  "pace",
  "pauses",
  "loudness",
  "strength",
  "emotion",
] as const;

export type ScoreBarKey = (typeof SCORE_BAR_KEYS)[number];

export type ScoreSide = "ok" | "too_low" | "too_high";

export interface ScoreBar {
  got: number;
  of: number;
  side: ScoreSide;
  missed_word?: string | null;
}

export interface SpokenWord {
  text: string;
  start: number | null;
  end: number | null;
}

export interface TakeResult {
  score_name: string;
  total: number;
  flat: boolean;
  style: string;
  bars: Partial<Record<ScoreBarKey, ScoreBar>>;
  praise: string;
  tips: string[];
  words: SpokenWord[];
  better_take: string | null;
  warnings: string[];
}
