"use client";

import { useState } from "react";
import { MOODS } from "@/lib/lines";
import { ScreenHeading, Spinner, btnPrimary, btnSecondary } from "./ui";

interface Props {
  loading: boolean;
  /** undefined = surprise me. */
  onPick: (mood: string | undefined) => void;
}

export function MoodPicker({ loading, onPick }: Props) {
  const [custom, setCustom] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

  function pick(mood: string | undefined) {
    setPicked(mood ?? "surprise");
    onPick(mood);
  }

  return (
    <section aria-labelledby="mood-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <ScreenHeading id="mood-title">What do you want to play?</ScreenHeading>
        <p className="text-muted">Pick a mood and we&apos;ll write a fresh scene for it, or let us surprise you.</p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick moods">
        {MOODS.map((m) => (
          <button
            key={m}
            type="button"
            disabled={loading}
            onClick={() => pick(m)}
            className={`min-h-11 rounded-full border px-4 text-base transition-colors disabled:cursor-not-allowed ${
              loading && picked === m
                ? "border-spot bg-spot/15 text-ink"
                : "border-stage-600 bg-stage-800/70 text-ink hover:border-spot/70 disabled:opacity-50"
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <button type="button" disabled={loading} onClick={() => pick(undefined)} className={btnPrimary}>
        <span aria-hidden="true">✦</span> Surprise me
      </button>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const m = custom.trim();
          if (m) pick(m);
        }}
      >
        <label htmlFor="custom-mood" className="text-sm text-muted">
          Or describe your own
        </label>
        <div className="flex gap-2">
          <input
            id="custom-mood"
            type="text"
            value={custom}
            maxLength={60}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="e.g. nervous job interview"
            disabled={loading}
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 rounded-full border border-stage-600 bg-stage-800/70 px-4 text-base text-ink placeholder:text-muted/70 focus:border-spot"
          />
          <button type="submit" disabled={loading || !custom.trim()} className={btnSecondary}>
            Go
          </button>
        </div>
      </form>

      {loading && (
        <p role="status" className="flex items-center gap-3 text-base text-ink">
          <Spinner />
          Writing your scene… this can take up to half a minute.
        </p>
      )}
    </section>
  );
}
