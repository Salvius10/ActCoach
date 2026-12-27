import type { LanguageCode } from "./language";

export interface Scene {
  scene_id: string;
  language: LanguageCode;
  title: string;
  setup: string;
  character: string;
  partner_line: string;
  dialogue: string;
}

export interface MoodOption {
  id: string;
  value: string;
  label: string;
  subtitle: string;
}
