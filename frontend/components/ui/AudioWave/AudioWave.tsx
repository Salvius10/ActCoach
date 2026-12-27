"use client";

import { useEffect, useRef } from "react";
import styles from "./AudioWave.module.css";

interface AudioWaveProps {
  active: boolean;
  tone?: "blue" | "danger" | "light";
  getStream: () => MediaStream | null;
}

const BAR_COUNT = 28;

export function AudioWave({ active, tone = "blue", getStream }: AudioWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const levels = new Float32Array(BAR_COUNT);
    let audioContext: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let samples: Uint8Array<ArrayBuffer> | null = null;
    let frameId = 0;
    let lastDraw = 0;

    const stream = active ? getStream() : null;
    if (stream) {
      try {
        const AudioCtx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          audioContext = new AudioCtx();
          const source = audioContext.createMediaStreamSource(stream);
          analyser = audioContext.createAnalyser();
          analyser.fftSize = 1024;
          analyser.smoothingTimeConstant = 0.6;
          source.connect(analyser);
          samples = new Uint8Array(new ArrayBuffer(analyser.fftSize));
          void audioContext.resume().catch(() => undefined);
        }
      } catch {
        analyser = null;
      }
    }

    const draw = (time: number) => {
      frameId = requestAnimationFrame(draw);
      if (time - lastDraw < 1000 / 45) return;
      lastDraw = time;

      let level = 0;
      if (analyser && samples) {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let index = 0; index < samples.length; index += 1) {
          const normalized = (samples[index] - 128) / 128;
          sum += normalized * normalized;
        }
        level = Math.min(1, Math.sqrt(sum / samples.length) * 4.2);
      }

      levels.copyWithin(0, 1);
      levels[BAR_COUNT - 1] = level;

      const width = canvas.width;
      const height = canvas.height;
      context.clearRect(0, 0, width, height);
      if (width < 4 || height < 2) return;
      const gap = Math.min(3 * dpr, width / (BAR_COUNT * 2.2));
      const barWidth = Math.max(1, (width - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const radius = Math.max(0, Math.min(barWidth / 2, 3 * dpr));

      for (let index = 0; index < BAR_COUNT; index += 1) {
        const value = active ? levels[index] : 0;
        const barHeight = Math.max(2 * dpr, value * height);
        const x = index * (barWidth + gap);
        const y = (height - barHeight) / 2;
        const fade = 0.3 + (index / (BAR_COUNT - 1)) * 0.7;
        if (!active) {
          context.fillStyle = "rgba(147, 197, 253, 0.45)";
        } else if (tone === "danger") {
          context.fillStyle = `rgba(220, 38, 38, ${fade})`;
        } else if (tone === "light") {
          context.fillStyle = `rgba(255, 255, 255, ${fade})`;
        } else {
          context.fillStyle = `rgba(37, 99, 235, ${fade})`;
        }
        context.beginPath();
        context.roundRect(x, y, barWidth, barHeight, radius);
        context.fill();
      }
    };

    if (reduceMotion) {
      draw(performance.now());
      cancelAnimationFrame(frameId);
    } else {
      frameId = requestAnimationFrame(draw);
    }

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      void audioContext?.close().catch(() => undefined);
    };
  }, [active, getStream, tone]);

  return <canvas ref={canvasRef} aria-hidden="true" className={styles.canvas} />;
}
