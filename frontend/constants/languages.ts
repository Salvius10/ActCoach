import type { LanguageCode, LanguageOption } from "@/types";

export const DEFAULT_LANGUAGE: LanguageCode = "en-IN";

export const LANGUAGES: readonly LanguageOption[] = [
  { code: "en-IN", name: "English", native: "English", htmlLang: "en-IN" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", htmlLang: "ta-IN" },
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", htmlLang: "hi-IN" },
];

export const MIC_CHECK_LINES: Record<LanguageCode, string> = {
  "en-IN": "This morning I went to the market and bought fresh vegetables.",
  "ta-IN": "இன்று காலை நான் கடைக்குச் சென்று காய்கறிகளும் பழங்களும் வாங்கி வந்தேன்.",
  "hi-IN": "आज सुबह मैं बाज़ार गया और ताज़ी सब्ज़ियाँ और फल खरीदकर लाया।",
};

export function getLanguageOption(code: LanguageCode): LanguageOption {
  return LANGUAGES.find((item) => item.code === code) ?? LANGUAGES[0];
}

export function isLanguageCode(value: unknown): value is LanguageCode {
  return value === "en-IN" || value === "ta-IN" || value === "hi-IN";
}
