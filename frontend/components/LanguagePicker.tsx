"use client";

import { LANGUAGES, type Lang } from "@/lib/lines";
import { ArrowIcon, ScreenHeading, stagger } from "./ui";

const STEPS: readonly [string, string][] = [
  ["Hear", "the other character's cue"],
  ["Act", "your line in one take"],
  ["Review", "score, notes and a better take"],
];

/**
 * The opening title card. Phones: headline, languages, steps in one column.
 * Desktop: headline and steps on the left, the language choice as the big target on the right.
 */
export function LanguagePicker({ current, onPick }: { current: Lang | null; onPick: (lang: Lang) => void }) {
  return (
    <section
      aria-labelledby="language-title"
      className="flex flex-col gap-10 pt-4 sm:pt-10 lg:grid lg:min-h-[calc(100dvh-17rem)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:content-center lg:gap-x-20 lg:gap-y-14 lg:pt-4"
    >
      <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-1 lg:gap-8">
        <p className="kicker reveal flex items-center gap-3 text-spot" style={stagger(0)}>
          <span aria-hidden="true" className="h-px w-8 bg-spot/60" />A voice acting coach
        </p>
        <ScreenHeading
          id="language-title"
          className="font-display text-[3.5rem] leading-[0.94] tracking-[-0.025em] text-ink sm:text-[5.25rem] lg:text-[6.4rem] xl:text-[7.25rem]"
        >
          <span className="line" style={stagger(0)}>
            <span>Every line</span>
          </span>
          <span className="line" style={stagger(1)}>
            <span>has more than</span>
          </span>
          <span className="line" style={stagger(2)}>
            <span>
              one <em className="text-tungsten pr-[0.08em]">truth.</em>
            </span>
          </span>
        </ScreenHeading>
        <p className="reveal max-w-md text-lg leading-relaxed text-muted lg:text-xl" style={stagger(4)}>
          Get a short scene. Hear the other character. Act your line, and see how well your voice carried it.
        </p>
      </div>

      <div className="flex flex-col gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:gap-4 lg:self-center">
        <div className="reveal flex items-center justify-between" style={stagger(5)}>
          <h3 className="kicker text-spot">Choose your language</h3>
          <span className="kicker hidden text-muted sm:inline">Scenes · notes · mic check</span>
        </div>
        <ul className="flex flex-col gap-2.5 lg:gap-3.5">
          {LANGUAGES.map((l, i) => {
            const selected = current === l.code;
            return (
              <li key={l.code} className="reveal" style={stagger(6 + i)}>
                <button
                  type="button"
                  onClick={() => onPick(l.code)}
                  aria-current={selected ? "true" : undefined}
                  className={`group panel relative flex min-h-20 w-full items-center gap-5 overflow-hidden px-5 py-4 text-left transition-transform duration-150 ease-out active:scale-[0.985] sm:px-6 lg:min-h-28 lg:gap-7 lg:px-8 ${
                    selected ? "shadow-[inset_0_0_0_1px_rgb(242_178_87/0.55),0_30px_60px_-32px_rgb(0_0_0/0.95)]!" : ""
                  }`}
                >
                  {/* Key light sweeping across on hover/focus. */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 origin-left scale-x-0 bg-[linear-gradient(90deg,rgb(242_178_87/0.18),rgb(242_178_87/0.02)_70%,transparent)] transition-transform duration-500 ease-out-expo group-hover:scale-x-100 group-focus-visible:scale-x-100"
                  />
                  <span aria-hidden="true" className="kicker relative w-6 text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    lang={l.htmlLang}
                    className="relative font-display text-[2.15rem] leading-none text-ink lg:text-[2.9rem]"
                  >
                    {l.native}
                  </span>
                  <span className="relative ml-auto flex items-center gap-3">
                    {selected ? (
                      <span className="kicker text-spot">Current</span>
                    ) : (
                      l.native !== l.name && <span className="kicker text-muted">{l.name}</span>
                    )}
                    <ArrowIcon className="h-5 w-5 text-spot transition-transform duration-300 ease-out group-hover:translate-x-1" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <ol
        aria-label="How a take works"
        className="reveal grid grid-cols-3 gap-2.5 lg:col-start-1 lg:row-start-2 lg:max-w-xl lg:gap-3.5"
        style={stagger(10)}
      >
        {STEPS.map(([title, detail], i) => (
          <li
            key={title}
            className="rounded-2xl bg-white/[0.025] px-3.5 py-3.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)] lg:px-5 lg:py-5"
          >
            <span className="kicker text-spot">{String(i + 1).padStart(2, "0")}</span>
            <p className="mt-2 font-display text-[1.45rem] leading-none text-ink lg:text-[1.8rem]">{title}</p>
            <p className="mt-1.5 text-xs leading-snug text-muted lg:text-sm">{detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
