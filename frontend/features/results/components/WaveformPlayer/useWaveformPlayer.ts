"use client";

import { useEffect, useRef, useState } from "react";

const PLAY_EVENT = "actcoach:waveform-play";

export function useWaveformPlayer(src: string) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    let probing = false;

    const handleMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      } else {
        probing = true;
        audio.currentTime = 1e7;
      }
    };

    const handleDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        if (probing) {
          probing = false;
          audio.currentTime = 0;
        }
      }
    };

    const handleTime = () => {
      if (!probing) setTime(audio.currentTime);
    };

    const handlePlay = () => {
      setPlaying(true);
      window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: audio }));
    };

    const handlePause = () => setPlaying(false);

    const handleEnded = () => {
      setPlaying(false);
      setTime(0);
    };

    const handleOther = (event: Event) => {
      if ((event as CustomEvent<HTMLAudioElement>).detail !== audio) {
        audio.pause();
      }
    };

    audio.addEventListener("loadedmetadata", handleMeta);
    audio.addEventListener("durationchange", handleDuration);
    audio.addEventListener("timeupdate", handleTime);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);
    window.addEventListener(PLAY_EVENT, handleOther);
    if (audio.readyState >= 1) handleMeta();

    return () => {
      audio.removeEventListener("loadedmetadata", handleMeta);
      audio.removeEventListener("durationchange", handleDuration);
      audio.removeEventListener("timeupdate", handleTime);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
      window.removeEventListener(PLAY_EVENT, handleOther);
      audio.pause();
    };
  }, [src]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  };

  const seekRatio = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(duration) || duration <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    audio.currentTime = clamped * duration;
    setTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, time / duration) : 0;

  return { audioRef, playing, time, duration, progress, toggle, seekRatio };
}
