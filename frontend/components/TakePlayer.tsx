"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { PauseIcon, PlayIcon } from "./ui";

interface Props {
  src: string;
  /** "A" / "B" slate letter. */
  tag: string;
  title: string;
  sub?: string;
  /** Tungsten accent for the corrected take. */
  accent?: boolean;
}

const PLAY_EVENT = "takeplayer:play";

function clock(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/**
 * A small custom player (native <audio> controls don't fit the set). Only one take plays at a time.
 * Chrome reports Infinity as the duration of MediaRecorder webm blobs until it has scanned them, so on
 * load we seek far ahead once to make it work the duration out, then come back to the start.
 */
export function TakePlayer({ src, tag, title, sub, accent = false }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    let probing = false;

    const onMeta = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) setDuration(a.duration);
      else {
        probing = true;
        a.currentTime = 1e7;
      }
    };
    const onDuration = () => {
      if (Number.isFinite(a.duration) && a.duration > 0) {
        setDuration(a.duration);
        if (probing) {
          probing = false;
          a.currentTime = 0;
        }
      }
    };
    const onTime = () => {
      if (!probing) setTime(a.currentTime);
    };
    const onPlay = () => {
      setPlaying(true);
      window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: a }));
    };
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setTime(0);
    };
    const onOther = (e: Event) => {
      if ((e as CustomEvent<HTMLAudioElement>).detail !== a) a.pause();
    };

    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", onDuration);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("ended", onEnded);
    window.addEventListener(PLAY_EVENT, onOther);
    if (a.readyState >= 1) onMeta();
    return () => {
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("durationchange", onDuration);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("ended", onEnded);
      window.removeEventListener(PLAY_EVENT, onOther);
      a.pause();
    };
  }, [src]);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) void a.play().catch(() => setPlaying(false));
    else a.pause();
  }

  function seek(v: number) {
    const a = audioRef.current;
    if (!a || !Number.isFinite(v)) return;
    a.currentTime = v;
    setTime(v);
  }

  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const fill = accent ? "var(--color-spot)" : "var(--color-ink)";

  return (
    <div
      className={`panel flex flex-col gap-3 px-4 py-4 ${
        accent ? "shadow-[inset_0_0_0_1px_rgb(242_178_87/0.35),0_30px_60px_-32px_rgb(0_0_0/0.95)]!" : ""
      }`}
    >
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={toggle}
          aria-label={`${playing ? "Pause" : "Play"} ${title}`}
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-full transition-[transform,background-color] duration-150 ease-out active:scale-[0.94] ${
            accent
              ? "bg-[radial-gradient(circle_at_50%_30%,#ffe0a8,#f2b257_60%,#d9892f)] text-void shadow-[0_8px_24px_-8px_rgb(242_178_87/0.8)]"
              : "bg-white/[0.08] text-ink shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] hover:bg-white/[0.14]"
          }`}
        >
          {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <span className={`kicker ${accent ? "text-spot" : "text-muted"}`}>Take {tag}</span>
          </p>
          <p className="font-display text-[1.45rem] leading-tight text-ink">{title}</p>
          {sub && <p className="text-xs leading-snug text-muted">{sub}</p>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="range"
          className="scrub"
          min={0}
          max={duration || 0}
          step={0.01}
          value={Math.min(time, duration || 0)}
          disabled={!duration}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label={`Seek ${title}`}
          aria-valuetext={`${clock(time)} of ${clock(duration)}`}
          style={{ "--p": `${pct}%`, "--fill": fill } as CSSProperties}
        />
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
          {clock(time)} / {clock(duration)}
        </span>
      </div>
    </div>
  );
}
