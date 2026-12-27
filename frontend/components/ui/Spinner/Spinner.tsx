import styles from "./Spinner.module.css";

interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Spinner({ size = "md", className = "" }: SpinnerProps) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.spinner} ${styles[size]} ${className}`.trim()}
    />
  );
}

export function WaveLoader() {
  return (
    <svg aria-hidden="true" viewBox="0 0 72 44" className={styles.waveLoader}>
      <rect x="6" y="8" width="7" height="28" rx="3.5" fill="currentColor" className={`${styles.bar} ${styles.barOne}`} />
      <rect x="19" y="4" width="7" height="36" rx="3.5" fill="currentColor" className={`${styles.bar} ${styles.barTwo}`} />
      <rect x="32" y="2" width="7" height="40" rx="3.5" fill="currentColor" className={`${styles.bar} ${styles.barThree}`} />
      <rect x="45" y="4" width="7" height="36" rx="3.5" fill="currentColor" className={`${styles.bar} ${styles.barFour}`} />
      <rect x="58" y="8" width="7" height="28" rx="3.5" fill="currentColor" className={`${styles.bar} ${styles.barFive}`} />
    </svg>
  );
}
