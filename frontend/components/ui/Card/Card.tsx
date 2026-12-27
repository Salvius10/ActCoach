import type { ReactNode } from "react";
import styles from "./Card.module.css";

type CardVariant = "default" | "subtle" | "elevated";
type CardPadding = "none" | "sm" | "md" | "lg";

interface CardProps {
  variant?: CardVariant;
  padding?: CardPadding;
  className?: string;
  children: ReactNode;
}

const PADDING_CLASS: Record<CardPadding, string> = {
  none: "",
  sm: styles.padSm,
  md: styles.padMd,
  lg: styles.padLg,
};

export function Card({
  variant = "default",
  padding = "md",
  className = "",
  children,
}: CardProps) {
  const classes = [
    styles.card,
    variant !== "default" ? styles[variant] : "",
    PADDING_CLASS[padding],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <div className={classes}>{children}</div>;
}
