"use client";

import { useEffect, useRef } from "react";

interface Props {
  /** True while recording: the wave listens to the mic. */
  active: boolean;
  /** Returns the open mic stream (from useRecorder().getStream). */
  getStream: () => MediaStream | null;
  className?: string;
}

const BARS = 40;

/**
 * Live level meter drawn on a canvas, straight from the mic stream. It runs in requestAnimationFrame and never
 * touches React state, so it can't cause re-renders. Reading the stream doesn't affect the MediaRecorder.
 * If audio analysis isn't available (an iOS AudioContext that won't start), it simply stays flat.
 */
export function LiveWave({ active, getStream, className = "" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx2d = canvas?.getContext("2d");
    if (!canvas || !ctx2d) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fit = () => {
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const levels = new Float32Array(BARS);
    let audio: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let data: Uint8Array<ArrayBuffer> | null = null;
    let raf = 0;
    let last = 0;

    const stream = active ? getStream() : null;
    if (stream) {
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          audio = new Ctx();
          const source = audio.createMediaStreamSource(stream);
          analyser = audio.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.6;
          source.connect(analyser);
          data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
          void audio.resume().catch(() => {});
        }
      } catch {
        analyser = null;
      }
    }

    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 1000 / 45) return; // ~45 fps is plenty for a meter
      last = t;

      // Current loudness (RMS of the waveform), pushed in from the right.
      let level = 0;
      if (analyser && data) {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        level = Math.min(1, Math.sqrt(sum / data.length) * 4.2);
      }
      levels.copyWithin(0, 1);
      levels[BARS - 1] = level;

      const w = canvas.width;
      const h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);
      const gap = 3 * dpr;
      const bw = (w - gap * (BARS - 1)) / BARS;
      for (let i = 0; i < BARS; i++) {
        const v = active ? levels[i] : 0;
        const bh = Math.max(2 * dpr, v * h);
        const x = i * (bw + gap);
        const y = (h - bh) / 2;
        const age = i / (BARS - 1); // older bars fade out to the left
        ctx2d.fillStyle = active ? `rgba(255, 61, 82, ${0.25 + age * 0.75})` : "rgba(245, 238, 228, 0.18)";
        ctx2d.beginPath();
        ctx2d.roundRect(x, y, bw, bh, Math.min(bw / 2, 3 * dpr));
        ctx2d.fill();
      }
    };

    if (reduce) {
      draw(performance.now());
      cancelAnimationFrame(raf);
    } else {
      raf = requestAnimationFrame(draw);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      void audio?.close().catch(() => {});
    };
  }, [active, getStream]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`block h-10 w-full ${className}`} />;
}
