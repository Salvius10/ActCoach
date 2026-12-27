import styles from "./BackgroundWash.module.css";

export function BackgroundWash() {
  return (
    <div aria-hidden="true" className={styles.wash}>
      <div className={styles.skyGradient} />
      <svg
        viewBox="0 0 1440 720"
        preserveAspectRatio="xMidYMid slice"
        className={styles.waveRibbon}
      >
        <defs>
          <linearGradient id="waveFill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.14" />
            <stop offset="50%" stopColor="#60a5fa" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id="waveStroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
            <stop offset="50%" stopColor="#93c5fd" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.26" />
          </linearGradient>
        </defs>
        <path
          d="M-40,350 C190,190 380,500 660,310 C940,125 1140,460 1480,265"
          fill="none"
          stroke="url(#waveStroke)"
          strokeWidth="3"
          className={styles.ribbonLine}
        />
        <path
          d="M-40,395 C230,235 440,545 710,345 C980,155 1180,490 1480,315"
          fill="none"
          stroke="url(#waveFill)"
          strokeWidth="10"
          strokeLinecap="round"
          className={styles.ribbonBand}
        />
        <path
          d="M-40,455 C220,565 480,270 760,420 C1040,560 1230,285 1480,390 L1480,720 L-40,720 Z"
          fill="url(#waveFill)"
          opacity="0.55"
        />
        <circle cx="170" cy="302" r="7" fill="#2563eb" className={styles.dotOne} />
        <circle cx="1280" cy="272" r="8" fill="#2563eb" className={styles.dotTwo} />
        <circle cx="1185" cy="382" r="4.5" fill="#1d4ed8" className={styles.dotThree} />
      </svg>
      <div className={styles.fadeToWhite} />
    </div>
  );
}
