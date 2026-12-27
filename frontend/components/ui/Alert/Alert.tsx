import type { ReactNode } from "react";
import { CloseIcon } from "../Icons";
import styles from "./Alert.module.css";

interface AlertProps {
  tone: "warning" | "error";
  messages?: string[];
  onDismiss?: () => void;
  dismissLabel?: string;
  children?: ReactNode;
}

export function Alert({
  tone,
  messages,
  onDismiss,
  dismissLabel = "Dismiss",
  children,
}: AlertProps) {
  if (messages && messages.length === 0) return null;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`${styles.alert} ${styles[tone]}`}
    >
      <div>
        {messages ? (
          <ul className={styles.list}>
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : (
          children
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className={styles.closeButton}
        >
          <CloseIcon />
        </button>
      )}
    </div>
  );
}
