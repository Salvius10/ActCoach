"use client";

import type { TakeResult } from "@/lib/api";
import { languageInfo, type Lang } from "@/lib/lines";
import { ScoreBars, formatDelta } from "./ScoreBars";
import { ScreenHeading, btnPrimary, btnSecondary } from "./ui";

interface Props {
  result: TakeResult;
  /** The previous take of this same scene, if any. */
  previous: TakeResult | null;
  /** Object URL of the local recording that was scored. */
  takeUrl: string | null;
  language: Lang;
  onRetry: () => void;
  onNewScene: () => void;
}

function wavSrc(b64: string): string {
  return b64.startsWith("data:") ? b64 : `data:audio/wav;base64,${b64}`;
}

export function Results({ result, previous, takeUrl, language, onRetry, onNewScene }: Props) {
  const lang = languageInfo(language).htmlLang;
  // Only compare like with like: same scoring mode.
  const prev = previous && previous.score_name === result.score_name ? previous : null;
  const totalDelta = prev ? result.total - prev.total : null;
  const heard = result.words.map((w) => w.text).filter(Boolean).join(" ");

  return (
    <section aria-labelledby="results-title" className="flex flex-col gap-5">
      {/* 1. Score first */}
      <div className="card relative overflow-hidden px-5 py-6 text-center sm:py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-72 rounded-full bg-spot/25 blur-3xl"
        />
        <ScreenHeading id="results-title" className="relative text-base font-semibold uppercase tracking-[0.18em] text-spot">
          {result.score_name}
        </ScreenHeading>
        <p className="relative mt-2 font-display leading-none">
          <span className="text-8xl font-bold tabular-nums text-ink sm:text-9xl">{Math.round(result.total)}</span>
          <span className="ml-1 text-2xl text-muted">
            <span aria-hidden="true">/</span>
            <span className="sr-only"> out of </span>100
          </span>
        </p>
        {totalDelta !== null && (
          <p className="relative mt-3 text-base">
            <span
              className={`rounded-full bg-stage-800 px-3 py-1 font-semibold tabular-nums ${
                totalDelta > 0 ? "text-good" : totalDelta < 0 ? "text-warn" : "text-muted"
              }`}
            >
              {totalDelta === 0 ? "Same as your last take" : `Total ${formatDelta(totalDelta)} since your last take`}
            </span>
          </p>
        )}
      </div>

      {/* 2. The style it matched */}
      {result.style && (
        <div className="card px-5 py-5">
          <p className="text-lg text-ink">
            You played it as: <span className="font-display text-2xl font-semibold text-spot">{result.style}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            There&apos;s more than one right way to play this line. Your take was scored against the way it matched best.
          </p>
        </div>
      )}

      {/* 3. Praise, then tips */}
      {(result.praise || result.tips.length > 0) && (
        <div className="card flex flex-col gap-4 px-5 py-5">
          {result.praise && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-good">What worked</h3>
              <p lang={lang} className="mt-1 text-lg leading-relaxed text-ink">
                {result.praise}
              </p>
            </div>
          )}
          {result.tips.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-spot">Next time</h3>
              <ul className="mt-1 flex flex-col gap-2">
                {result.tips.slice(0, 2).map((t) => (
                  <li key={t} lang={lang} className="flex gap-2 text-lg leading-relaxed text-ink">
                    <span aria-hidden="true" className="text-spot">→</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 4. Bars */}
      <div className="card px-5 py-5">
        <h3 className="mb-4 font-display text-xl font-semibold text-ink">How your voice carried it</h3>
        <ScoreBars bars={result.bars} previous={prev?.bars ?? null} />
      </div>

      {/* 5. Players */}
      <div className="card flex flex-col gap-4 px-5 py-5">
        {takeUrl && (
          <div>
            <h3 className="mb-2 font-semibold text-ink">Your take</h3>
            <audio controls preload="metadata" src={takeUrl} aria-label="Your take">
              Your browser can&apos;t play this recording.
            </audio>
          </div>
        )}
        {result.better_take && (
          <div>
            <h3 className="font-semibold text-ink">Better take</h3>
            <p className="mb-2 text-sm text-muted">Your own voice, nudged toward the target pitch, pace, pauses and volume.</p>
            <audio controls preload="metadata" src={wavSrc(result.better_take)} aria-label="Better take">
              Your browser can&apos;t play this recording.
            </audio>
          </div>
        )}
        {heard && (
          <details className="text-sm text-muted">
            <summary className="cursor-pointer py-2 font-medium text-ink">What we heard</summary>
            <p lang={lang} className="leading-relaxed">
              {heard}
            </p>
          </details>
        )}
      </div>

      {/* 6. Next step */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={onRetry} className={`${btnPrimary} flex-1`}>
          Try again
        </button>
        <button type="button" onClick={onNewScene} className={`${btnSecondary} flex-1`}>
          New scene
        </button>
      </div>
    </section>
  );
}
