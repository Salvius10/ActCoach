"use client";

import { useEffect, useRef } from "react";
import type { Scene } from "@/lib/api";
import { languageInfo } from "@/lib/lines";
import { Equalizer, ScreenHeading, stagger } from "./ui";

export type SceneFocus = "partner" | "dialogue" | null;

interface Props {
  scene: Scene;
  /** Light up the line that matters right now: the cue while it plays, your line while recording. */
  focus?: SceneFocus;
  /** Take number on this scene, for the slate. */
  take?: number;
}

/** The scene, set like a page of screenplay inside a viewfinder. */
export function SceneCard({ scene, focus = null, take }: Props) {
  const info = languageInfo(scene.language);
  const lang = info.htmlLang;
  const partnerOn = focus === "partner";
  const dialogueOn = focus === "dialogue";
  const partnerRef = useRef<HTMLDivElement>(null);
  const dialogueRef = useRef<HTMLDivElement>(null);

  // Keep the active line visible above the sticky deck on short phone screens.
  useEffect(() => {
    const el = focus === "partner" ? partnerRef.current : focus === "dialogue" ? dialogueRef.current : null;
    // Desktop shows the whole scene beside the deck, so there is nothing to bring into view.
    if (!el || window.matchMedia("(min-width: 1024px)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [focus]);

  return (
    <article
      aria-labelledby="scene-title"
      className="frame panel reveal mx-1 flex flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8 lg:mx-0 lg:gap-8 lg:px-12 lg:py-11"
    >
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="kicker text-spot">{take ? `Scene · Take ${String(take).padStart(2, "0")}` : "Scene"}</p>
          <p className="kicker text-muted">{info.native}</p>
        </div>
        <ScreenHeading
          id="scene-title"
          lang={lang}
          className="font-display text-[2.4rem] leading-[1.02] tracking-[-0.015em] text-ink sm:text-5xl lg:text-[4rem]"
        >
          {scene.title || "Untitled scene"}
        </ScreenHeading>
        {scene.setup && (
          <p
            lang={lang}
            className="reveal max-w-2xl text-[0.97rem] leading-relaxed text-muted lg:text-lg"
            style={stagger(1)}
          >
            {scene.setup}
          </p>
        )}
      </header>

      <div
        aria-hidden="true"
        className="h-px bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.14),transparent)]"
      />

      {scene.partner_line && (
        <div
          ref={partnerRef}
          className={`reveal scroll-mt-4 scroll-mb-64 rounded-2xl px-4 py-4 transition-[background-color,box-shadow] duration-300 ${
            partnerOn
              ? "bg-spot/[0.07] shadow-[inset_0_0_0_1px_rgb(242_178_87/0.45),0_0_40px_-16px_rgb(242_178_87/0.6)]"
              : ""
          }`}
          style={stagger(2)}
        >
          <p className={`kicker flex items-center justify-center gap-2 ${partnerOn ? "text-spot" : "text-muted"}`}>
            {partnerOn && <Equalizer />}
            They say
          </p>
          <p
            lang={lang}
            className="mt-2 text-center font-display text-[1.6rem] leading-[1.25] text-ink/80 sm:text-3xl lg:text-[2.35rem]"
          >
            “{scene.partner_line}”
          </p>
        </div>
      )}

      <div
        ref={dialogueRef}
        className={`reveal scroll-mt-4 scroll-mb-64 rounded-2xl px-4 py-5 transition-[background-color,box-shadow] duration-300 ${
          dialogueOn
            ? "bg-tally/[0.07] shadow-[inset_0_0_0_1px_rgb(255_61_82/0.6),0_0_50px_-14px_rgb(255_61_82/0.55)]"
            : "bg-white/[0.025] shadow-[inset_0_0_0_1px_rgb(242_178_87/0.22)]"
        }`}
        style={stagger(3)}
      >
        <p className={`kicker flex items-center justify-center gap-2 ${dialogueOn ? "text-tally" : "text-spot"}`}>
          {dialogueOn && (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-tally shadow-[0_0_8px_rgb(255_61_82)] motion-safe:animate-blink"
            />
          )}
          You{scene.character ? " · " : ""}
          {scene.character && <span lang={lang}>{scene.character}</span>}
        </p>
        <p
          lang={lang}
          className="mt-2.5 text-center font-display text-[2rem] leading-[1.16] text-ink sm:text-[2.5rem] lg:text-[3.25rem]"
        >
          {scene.dialogue}
        </p>
      </div>
    </article>
  );
}
