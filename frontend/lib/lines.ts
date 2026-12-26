/** Fixed copy shared across screens. Mic-check lines must stay identical to the backend's. */

export type Lang = "en-IN" | "ta-IN" | "hi-IN";

export interface LanguageInfo {
  code: Lang;
  /** English name, for screen readers and small labels. */
  name: string;
  /** Name in its own script. */
  native: string;
  /** BCP 47 tag for the `lang` attribute, so fonts and screen readers pick the right script. */
  htmlLang: string;
}

/** Tamil and English are the main languages; Hindi is still offered. */
export const LANGUAGES: readonly LanguageInfo[] = [
  { code: "en-IN", name: "English", native: "English", htmlLang: "en-IN" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", htmlLang: "ta-IN" },
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", htmlLang: "hi-IN" },
];

export function languageInfo(code: Lang): LanguageInfo {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

export function isLang(v: unknown): v is Lang {
  return v === "en-IN" || v === "ta-IN" || v === "hi-IN";
}

/** One neutral line per language, 8-12 words. Must match the backend exactly. */
export const MIC_CHECK_LINES: Record<Lang, string> = {
  "en-IN": "This morning I went to the market and bought fresh vegetables.",
  "ta-IN": "இன்று காலை நான் கடைக்குச் சென்று காய்கறிகளும் பழங்களும் வாங்கி வந்தேன்.",
  "hi-IN": "आज सुबह मैं बाज़ार गया और ताज़ी सब्ज़ियाँ और फल खरीदकर लाया।",
};

/** BUILD.md §10, verbatim. */
export const PRIVACY_NOTE =
  "Your recording is sent to Sarvam to time the words, and we delete our copy after scoring.";

/** Quick mood chips on the scene screen. "Surprise me" sends no mood. */
export const MOODS: readonly string[] = [
  "dying villain",
  "betrayed friend",
  "lottery winner",
  "proud parent",
  "lost traveller",
];
