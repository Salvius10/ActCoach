export type LanguageCode = "en-IN" | "ta-IN" | "hi-IN";

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  native: string;
  htmlLang: string;
}
