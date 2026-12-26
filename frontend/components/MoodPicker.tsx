"use client";

import { useState } from "react";
import { MOODS } from "@/lib/lines";
import { ArrowIcon, Leader, ScreenHeading, SparkIcon, btnPrimary, stagger } from "./ui";

interface Props {
  loading: boolean;
  /** undefined = surprise me. */
  onPick: (mood: string | undefined) => void;
}

/** A genre tag for each quick mood, like the label on a film can. */
const GENRE: Record<string, string> = {
  "dying villain": "Tragedy",
  "betrayed friend": "Drama",
  "lottery winner": "Comedy",
  "proud parent": "Heart",
  "lost traveller": "Adventure",
};

function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function MoodPicker({ loading, onPick }: Props) {
  const [custom, setCustom] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

  function pick(mood: string | undefined) {
    setPicked(mood ?? null);
    onPick(mood);
  }

  if (loading) {
    return (
      <section
        aria-labelledby="writing-title"
        className="flex flex-col items-center gap-7 pt-8 text-center lg:min-h-[calc(100dvh-20rem)] lg:justify-center lg:gap-9"
        role="status"
      >
        <div className="reveal">
          <Leader size={150} />
        </div>
        <div className="reveal flex flex-col items-center gap-3" style={stagger(1)}>
          <p className="kicker text-spot">{picked ? `Mood · ${picked}` : "Mood · surprise"}</p>
          <ScreenHeading
            id="writing-title"
            className="font-display text-[2.6rem] leading-[1.02] text-ink sm:text-5xl lg:text-7xl"
          >
            Writing your scene
            <span
              aria-hidden="true"
              className="ml-1 inline-block w-[0.08em] translate-y-[0.08em] bg-spot [animation:caret_1s_steps(1)_infinite]"
            >
              &nbsp;
            </span>
          </ScreenHeading>
          <p className="max-w-xs text-muted">
            A fresh scene and more than one right way to play it. This can take a few seconds.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="mood-title"
      className="flex flex-col gap-7 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:content-start lg:gap-x-16 lg:gap-y-8"
    >
      <div className="flex flex-col gap-4 lg:col-start-1">
        <p className="kicker reveal text-spot" style={stagger(0)}>
          Casting · pick your scene
        </p>
        <ScreenHeading
          id="mood-title"
          className="font-display text-[2.9rem] leading-[0.98] tracking-[-0.02em] text-ink sm:text-6xl lg:text-[5.5rem]"
        >
          <span className="line" style={stagger(0)}>
            <span>What are we</span>
          </span>
          <span className="line" style={stagger(1)}>
            <span>
              shooting <em className="text-tungsten pr-[0.08em]">tonight?</em>
            </span>
          </span>
        </ScreenHeading>
      </div>

      {/* Surprise me: the headline action, with a light sweep across it. */}
      <button
        type="button"
        onClick={() => pick(undefined)}
        className={`${btnPrimary} reveal group min-h-16 justify-between overflow-hidden px-6 text-lg lg:col-start-1 lg:min-h-18`}
        style={stagger(3)}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.55),transparent)] opacity-70 motion-safe:[animation:shimmer_3.2s_var(--ease-in-out-cubic)_infinite_1.2s]"
        />
        <span className="relative flex items-center gap-2.5">
          <SparkIcon className="h-5 w-5" />
          Surprise me
        </span>
        <span className="relative kicker text-void/70">Any mood</span>
      </button>

      <div className="flex flex-col gap-3 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:gap-4">
        <h3 className="kicker reveal text-muted" style={stagger(4)}>
          Or pick a mood
        </h3>
        <div className="grid grid-cols-2 gap-2.5 lg:gap-3.5" role="group" aria-label="Quick moods">
          {MOODS.map((m, i) => (
            <button
              key={m}
              type="button"
              onClick={() => pick(m)}
              className={`group panel reveal relative flex min-h-24 flex-col items-start justify-between overflow-hidden px-4 py-3.5 text-left lg:min-h-40 lg:px-6 lg:py-5 transition-transform duration-150 ease-out active:scale-[0.97] ${
                i === MOODS.length - 1 && MOODS.length % 2 === 1 ? "col-span-2" : ""
              }`}
              style={stagger(5 + i)}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-spot transition-transform duration-500 ease-out-expo group-hover:scale-x-100 group-focus-visible:scale-x-100"
              />
              <span className="kicker text-spot/90">{GENRE[m] ?? "Scene"}</span>
              <span className="flex w-full items-end justify-between gap-2">
                <span className="font-display text-[1.6rem] leading-[1.05] text-ink lg:text-[2.35rem]">
                  {titleCase(m)}
                </span>
                <ArrowIcon className="mb-1 h-4 w-4 shrink-0 text-muted transition-[transform,color] duration-300 group-hover:translate-x-0.5 group-hover:text-spot" />
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Your own mood, written like a screenplay slugline. */}
      <form
        className="reveal flex flex-col gap-2 lg:col-start-1"
        style={stagger(11)}
        onSubmit={(e) => {
          e.preventDefault();
          const m = custom.trim();
          if (m) pick(m);
        }}
      >
        <label htmlFor="custom-mood" className="kicker text-muted">
          Or write your own
        </label>
        <div className="panel flex items-center gap-2 rounded-full! py-1.5 pr-1.5 pl-5 focus-within:shadow-[inset_0_0_0_1px_rgb(242_178_87/0.6),0_30px_60px_-32px_rgb(0_0_0/0.95)]!">
          <span aria-hidden="true" className="kicker text-spot">
            Int.
          </span>
          <input
            id="custom-mood"
            type="text"
            value={custom}
            maxLength={60}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="a nervous job interview"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted/60"
          />
          <button
            type="submit"
            disabled={!custom.trim()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 font-mono text-[0.7rem] font-medium uppercase tracking-[0.2em] text-ink transition-[background-color,transform] duration-150 hover:bg-spot hover:text-void active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40"
          >
            Roll <ArrowIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </section>
  );
}
