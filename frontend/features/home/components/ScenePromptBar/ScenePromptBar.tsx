"use client";

import type { FormEvent } from "react";
import { APP_COPY } from "@/constants";
import { Button, SparkleIcon, Spinner } from "@/components/ui";
import styles from "./ScenePromptBar.module.css";

interface ScenePromptBarProps {
  value: string;
  loading?: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function ScenePromptBar({
  value,
  loading = false,
  onChange,
  onSubmit,
}: ScenePromptBarProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      <label htmlFor="scene-prompt-input" className="sr-only">
        {APP_COPY.promptPlaceholder}
      </label>
      <input
        id="scene-prompt-input"
        type="text"
        value={value}
        maxLength={60}
        onChange={(event) => onChange(event.target.value)}
        placeholder={APP_COPY.promptPlaceholder}
        autoComplete="off"
        className={styles.input}
      />
      <Button
        type="submit"
        variant="primary"
        size="md"
        disabled={loading}
        className={styles.submitButton}
      >
        {loading ? (
          <>
            <Spinner size="sm" />
            {APP_COPY.promptButtonBusy}
          </>
        ) : (
          <>
            <SparkleIcon className="h-3.5 w-3.5" />
            {APP_COPY.promptButton}
          </>
        )}
      </Button>
    </form>
  );
}
