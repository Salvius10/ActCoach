"use client";

import { BAR_KEYS, type Bar, type BarKey, type Side, type TakeResult } from "@/lib/api";
import { stagger } from "./ui";

const NAMES: Record<BarKey, string> = {
  pitch: "Pitch",
  pace: "Pace",
  pauses: "Pauses",
  loudness: "Loudness",
  strength: "Strength",
  emotion: "Emotion",
};

/** Words for each side. Never name an emotion the user "sounded": the model is wrong too often. */
const SIDE_WORDS: Record<BarKey, Record<Side, string>> = {
  pitch: { ok: "on target", too_low: "too low", too_high: "too high" },
  pace: { ok: "on target", too_low: "a bit slow", too_high: "a bit fast" },
  pauses: { ok: "on target", too_low: "too few", too_high: "too many" },
  loudness: { ok: "on target", too_low: "too soft", too_high: "too loud" },
  strength: { ok: "on target", too_low: "needs more force", too_high: "too forceful" },
  emotion: { ok: "the feeling comes through", too_low: "the feeling isn't clear yet", too_high: "the feeling isn't clear yet" },
};

export function sideWords(key: BarKey, side: Side): string {
  return SIDE_WORDS[key][side];
}

/** "+4", "−1.5" (true minus sign), "±0". */
export function formatDelta(d: number): string {
  const r = Math.round(d * 10) / 10;
  if (r === 0) return "±0";
  const abs = Math.abs(r);
  return `${r > 0 ? "+" : "\u2212"}${Number.isInteger(abs) ? abs : abs.toFixed(1)}`;
}

function formatGot(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

interface Props {
  bars: TakeResult["bars"];
  /** Bars from the previous take of the same scene, to show the change. */
  previous?: TakeResult["bars"] | null;
}

export function ScoreBars({ bars, previous }: Props) {
  const keys = BAR_KEYS.filter((k) => bars[k]);
  if (keys.length === 0) return null;
  return (
    <ul className="flex flex-col gap-5" aria-label="How each part of your delivery scored">
      {keys.map((k, i) => (
        <BarRow key={k} index={i} name={k} bar={bars[k] as Bar} previous={previous?.[k]} />
      ))}
    </ul>
  );
}

function BarRow({ index, name, bar, previous }: { index: number; name: BarKey; bar: Bar; previous?: Bar }) {
  const pct = bar.of > 0 ? Math.max(0, Math.min(100, (bar.got / bar.of) * 100)) : 0;
  const onTarget = bar.side === "ok" && !bar.missed_word;
  // In range overall, but the one pause that mattered was skipped.
  const words = bar.side === "ok" && bar.missed_word ? "a key pause is missing" : sideWords(name, bar.side);
  const delta = previous ? bar.got - previous.got : null;
  const deltaText = delta === null ? null : formatDelta(delta);
  const deltaTone =
    delta === null || Math.abs(delta) < 0.05
      ? "text-muted bg-white/[0.05]"
      : delta > 0
        ? "text-good bg-good/10"
        : "text-warn bg-warn/10";

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="kicker text-ink">{NAMES[name]}</span>
          <span className={`text-sm ${onTarget ? "text-good" : "text-warn"}`}>
            <span aria-hidden="true">{onTarget ? "✓ " : "↻ "}</span>
            {words}
          </span>
        </p>
        <p className="flex shrink-0 items-baseline gap-2 font-mono text-xs tabular-nums">
          {deltaText && (
            <span className={`rounded-full px-2 py-0.5 font-medium ${deltaTone}`}>
              <span className="sr-only">Change since your last take: {NAMES[name]} </span>
              {deltaText}
            </span>
          )}
          <span className="text-muted">
            <span className="text-sm text-ink">{formatGot(bar.got)}</span>
            <span aria-hidden="true">/</span>
            <span className="sr-only"> out of </span>
            {bar.of}
          </span>
        </p>
      </div>
      {/* Exposure meter: ten ticks, fill grows in from the left. */}
      <div aria-hidden="true" className="relative h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className={`meter-fill absolute inset-y-0 left-0 rounded-full ${
            onTarget
              ? "bg-[linear-gradient(90deg,#2f9e95,var(--color-good))] shadow-[0_0_12px_rgb(127_227_180/0.45)]"
              : "bg-[linear-gradient(90deg,var(--color-ember),var(--color-spot))] shadow-[0_0_12px_rgb(242_178_87/0.4)]"
          }`}
          style={{ width: `${pct}%`, ...stagger(index) }}
        />
        <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(10%-1px),rgb(5_4_5/0.9)_calc(10%-1px),rgb(5_4_5/0.9)_10%)]" />
      </div>
      {bar.missed_word && (
        <p className="text-sm text-muted">
          Try a pause before <span className="font-display text-base text-ink">“{bar.missed_word}”</span>
        </p>
      )}
    </li>
  );
}
