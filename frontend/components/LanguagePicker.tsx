"use client";

import { LANGUAGES, type Lang } from "@/lib/lines";
import { ScreenHeading } from "./ui";

export function LanguagePicker({ current, onPick }: { current: Lang | null; onPick: (lang: Lang) => void }) {
  return (
    <section aria-labelledby="language-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <ScreenHeading id="language-title" className="font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
          Step into the spotlight.
        </ScreenHeading>
        <p className="text-lg leading-relaxed text-muted">
          Get a short scene, hear the other character, act your line, and see how well your voice carried it.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold uppercase tracking-[0.18em] text-spot">Pick your language</h3>
        <ul className="flex flex-col gap-3">
          {LANGUAGES.map((l) => {
            const selected = current === l.code;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  onClick={() => onPick(l.code)}
                  aria-current={selected ? "true" : undefined}
                  className={`card flex min-h-16 w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:border-spot/60 ${
                    selected ? "border-spot/70!" : ""
                  }`}
                >
                  <span lang={l.htmlLang} className="text-2xl font-semibold text-ink">
                    {l.native}
                  </span>
                  {l.native !== l.name && <span className="text-sm text-muted">{l.name}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted">The scene, the mic-check line and your coaching tips come in this language.</p>
      </div>
    </section>
  );
}
