"use client";

import { useState } from "react";

interface UseHomeScreenOptions {
  onStartScene: (mood?: string) => void;
}

export function useHomeScreen({ onStartScene }: UseHomeScreenOptions) {
  const [prompt, setPrompt] = useState("");

  const submitPrompt = () => {
    const trimmed = prompt.trim();
    onStartScene(trimmed || undefined);
  };

  const selectMood = (mood: string) => {
    setPrompt(mood);
    onStartScene(mood);
  };

  return {
    prompt,
    setPrompt,
    submitPrompt,
    selectMood,
  };
}
