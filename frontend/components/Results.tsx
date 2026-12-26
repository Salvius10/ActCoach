"use client";

import type { TakeResult } from "@/lib/api";
import { languageInfo, type Lang } from "@/lib/lines";
import { CountUp } from "./CountUp";
import { ScoreBars, formatDelta } from "./ScoreBars";
import { TakePlayer } from "./TakePlayer";
import { ArrowIcon, ScreenHeading, btnPrimary, btnSecondary, stagger } from "./ui";

interface Props {
  result: TakeResult;
  /** The previous take of this same scene, if any. */
  previous: TakeResult | null;
  /** Object URL of the local recording that was scored. */
  takeUrl: string | null;
  language: Lang;
  /** Take number on this scene. */
  take: number;
  onRetry: () => void;
  onNewScene: () => void;
}

function wavSrc(b64: string): string {
  return b64.startsWith("data:") ? b64 : `data:audio/wav;base64,${b64}`;
}

/** A one-line verdict from the measured total (code, not an LLM). */
function verdict(total: number): string {
  if (total >= 85) return "That's a wrap.";
  if (total >= 70) return "Nearly there. One more?";
  if (total >= 50) return "Getting warmer.";
  return "Let's go again.";
}

const pad = (n: number) => String(n).padStart(2, "0");

export function Results({ result, previous, takeUrl, language, take, onRetry, onNewScene }: Props) {
  const lang = languageInfo(language).htmlLang;
  // Only compare like with like: same scoring mode.
  const prev = previous && previous.score_name === result.score_name ? previous : null;
  const totalDelta = prev ? result.total - prev.total : null;
  const heard = result.words
    .map((w) => w.text)
    .filter(Boolean)
    .join(" ");
  const tips = result.tips.slice(0, 2);

  return (
    <section aria-labelledby="results-title" className="flex flex-col gap-4 pt-2 lg:gap-6">
      {/* Desktop: the score rail sticks while the notes scroll, but only within this two-column block. */}
      <div className="contents lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-6">
        <div className="contents lg:sticky lg:top-24 lg:flex lg:flex-col lg:gap-6">
          {/* 1. The score */}
          <div className="frame panel reveal relative mx-1 overflow-hidden px-6 pt-6 pb-7 text-center lg:mx-0 lg:px-8 lg:pt-8 lg:pb-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[54%] left-1/2 h-44 w-[30rem] max-w-[140%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-spot/20 blur-3xl"
            />
            <div aria-hidden="true" className="flare pointer-events-none absolute inset-x-0 top-[54%] h-px" />
            <div className="relative flex items-center justify-between">
              <ScreenHeading id="results-title" className="kicker text-spot">
                {result.score_name}
              </ScreenHeading>
              <span className="kicker text-muted">Take {pad(take)}</span>
            </div>
            <p className="relative mt-3 font-display leading-[0.8]">
              <CountUp
                value={result.total}
                className="text-tungsten text-[8.5rem] sm:text-[10.5rem] lg:text-[11.5rem]"
              />
              <span className="ml-1 text-3xl text-muted">
                <span aria-hidden="true">/</span>
                <span className="sr-only"> out of </span>100
              </span>
            </p>
            <p className="relative mt-4 font-display text-2xl text-ink/90 italic">{verdict(result.total)}</p>
            {totalDelta !== null && (
              <p className="relative mt-3">
                <span
                  className={`inline-flex rounded-full px-3 py-1 font-mono text-xs font-medium tabular-nums ${
                    totalDelta > 0
                      ? "bg-good/10 text-good"
                      : totalDelta < 0
                        ? "bg-warn/10 text-warn"
                        : "bg-white/[0.06] text-muted"
                  }`}
                >
                  {totalDelta === 0
                    ? "Same as your last take"
                    : `${formatDelta(totalDelta)} since take ${pad(take - 1)}`}
                </span>
              </p>
            )}
          </div>

          {/* 2. The way it matched */}
          {result.style && (
            <div className="panel reveal px-6 py-6" style={stagger(1)}>
              <p className="kicker text-muted">You played it as</p>
              <p className="mt-2 font-display text-[2.9rem] leading-[1] text-tungsten italic">{result.style}</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                There&apos;s more than one right way to play this line. Your take was scored against the way it matched
                best.
              </p>
            </div>
          )}
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {/* 3. Director's notes: praise, then tips */}
          {(result.praise || tips.length > 0) && (
            <div className="panel reveal flex flex-col gap-5 px-6 py-6 lg:gap-6 lg:px-9 lg:py-8" style={stagger(2)}>
              <p className="kicker flex items-center gap-3 text-muted">
                <span aria-hidden="true" className="h-px w-6 bg-white/25" />
                Director&apos;s notes
              </p>
              {result.praise && (
                <div>
                  <h3 className="kicker text-good">What worked</h3>
                  <p lang={lang} className="mt-1.5 font-display text-[1.6rem] leading-[1.25] text-ink lg:text-[2rem]">
                    {result.praise}
                  </p>
                </div>
              )}
              {tips.length > 0 && (
                <div>
                  <h3 className="kicker text-spot">Next take</h3>
                  <ol className="mt-2 flex flex-col gap-3">
                    {tips.map((t, i) => (
                      <li
                        key={t}
                        lang={lang}
                        className="flex gap-3.5 text-[1.05rem] leading-relaxed text-ink lg:text-lg"
                      >
                        <span aria-hidden="true" className="kicker mt-1.5 text-spot">
                          {pad(i + 1)}
                        </span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          {/* 4. The readout */}
          <div className="panel reveal px-6 py-6 lg:px-9 lg:py-8" style={stagger(3)}>
            <div className="mb-5 flex items-baseline justify-between gap-3">
              <h3 className="font-display text-[1.9rem] leading-none text-ink">The readout</h3>
              <span className="kicker text-muted">vs your sound check</span>
            </div>
            <ScoreBars bars={result.bars} previous={prev?.bars ?? null} />
          </div>
        </div>
      </div>

      {/* 5. A / B */}
      {(takeUrl || result.better_take) && (
        <div className="reveal grid gap-3 sm:grid-cols-2 lg:gap-6" style={stagger(4)}>
          {takeUrl && <TakePlayer src={takeUrl} tag="A" title="Your take" sub="Exactly as you recorded it." />}
          {result.better_take && (
            <TakePlayer
              src={wavSrc(result.better_take)}
              tag="B"
              title="Better take"
              sub="Your own voice, nudged toward the target pitch, pace, pauses and volume."
              accent
            />
          )}
        </div>
      )}

      {heard && (
        <details className="group panel reveal px-6 py-1 lg:px-9" style={stagger(5)}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between kicker text-muted [&::-webkit-details-marker]:hidden">
            What we heard
            <span aria-hidden="true" className="text-base transition-transform duration-200 group-open:rotate-45">
              +
            </span>
          </summary>
          <p lang={lang} className="pb-5 font-display text-xl leading-relaxed text-ink/85">
            {heard}
          </p>
        </details>
      )}

      {/* 6. Next step */}
      <div className="reveal flex flex-col gap-3 pt-2 sm:flex-row lg:justify-end" style={stagger(6)}>
        <button type="button" onClick={onRetry} className={`${btnPrimary} group flex-1 lg:min-w-60 lg:flex-none`}>
          Take {pad(take + 1)}
          <ArrowIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
        </button>
        <button type="button" onClick={onNewScene} className={`${btnSecondary} flex-1 lg:min-w-48 lg:flex-none`}>
          New scene
        </button>
      </div>
    </section>
  );
}
