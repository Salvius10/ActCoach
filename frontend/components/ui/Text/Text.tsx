import type { ReactNode } from "react";
import styles from "./Text.module.css";

type TextVariant = "lead" | "body" | "muted" | "label" | "caption";
type TextTag = "p" | "span" | "div";

interface TextProps {
  as?: TextTag;
  variant?: TextVariant;
  family?: "sans" | "serif";
  align?: "left" | "center";
  lang?: string;
  className?: string;
  children: ReactNode;
}

export function Text({
  as = "p",
  variant = "body",
  family = "sans",
  align = "left",
  lang,
  className = "",
  children,
}: TextProps) {
  const Tag = as;
  const classes = [
    styles.text,
    styles[variant],
    family === "serif" ? styles.serif : "",
    align === "center" ? styles.center : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag lang={lang} className={classes}>
      {children}
    </Tag>
  );
}
