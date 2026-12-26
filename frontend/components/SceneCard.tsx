"use client";

import { useEffect, useRef } from "react";
import type { Scene } from "@/lib/api";
import { languageInfo } from "@/lib/lines";
import { ScreenHeading } from "./ui";

export type SceneFocus = "partner" | "dialogue" | null;

interface Props {
  scene: Scene;
  /** Light up the line that matters right now: the cue while it plays, your line while recording. */
  focus?: SceneFocus;
}

export function SceneCard({ scene, focus = null }: Props) {
  const lang = languageInfo(scene.language).htmlLang;
  const partnerOn = focus === "partner";
  const dialogueOn = focus === "dialogue";
  const partnerRef = useRef<HTMLDivElement>(null);
  const dialogueRef = useRef<HTMLDivElement>(null);

  // Keep the active line visible above the sticky record bar on short phone screens.
  useEffect(() => {
    const el = focus === "partner" ? partnerRef.current : focus === "dialogue" ? dialogueRef.current : null;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [focus]);

  return (
    <article aria-labelledby="scene-title" className="card flex flex-col gap-5 p-5 sm:p-6">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-spot">Your scene</p>
        <ScreenHeading id="scene-title" lang={lang} className="font-display text-2xl font-semibold leading-snug text-ink">
          {scene.title || "Untitled scene"}
        </ScreenHeading>
        {scene.setup && (
          <p lang={lang} className="text-[0.95rem] leading-relaxed text-muted">
            {scene.setup}
          </p>
        )}
        {scene.character && (
          <p className="text-sm text-muted">
            You play: <span lang={lang} className="font-semibold text-ink">{scene.character}</span>
          </p>
        )}
      </header>

      {scene.partner_line && (
        <div
          ref={partnerRef}
          className={`scroll-mt-4 scroll-mb-56 rounded-2xl border px-4 py-3 transition-colors ${
            partnerOn ? "border-spot/70 bg-spot/10" : "border-stage-600 bg-stage-800/60"
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">They say</p>
          <p lang={lang} className="mt-1 text-lg leading-relaxed text-ink">
            “{scene.partner_line}”
          </p>
        </div>
      )}

      <div
        ref={dialogueRef}
        className={`scroll-mt-4 scroll-mb-56 rounded-2xl border px-4 py-4 transition-colors ${
          dialogueOn ? "border-curtain bg-curtain/15" : "border-spot/30 bg-stage-800/40"
        }`}
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-spot">Your line</p>
        <p lang={lang} className="mt-1 text-xl font-semibold leading-snug text-ink sm:text-2xl">
          {scene.dialogue}
        </p>
      </div>
    </article>
  );
}
