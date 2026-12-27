"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./Heading.module.css";

type HeadingSize = "hero" | "title" | "section" | "card";
type HeadingTag = "h1" | "h2" | "h3";

interface HeadingProps {
  as?: HeadingTag;
  size?: HeadingSize;
  id?: string;
  lang?: string;
  align?: "left" | "center";
  autoFocus?: boolean;
  className?: string;
  children: ReactNode;
}

export function Heading({
  as = "h2",
  size = "title",
  id,
  lang,
  align = "left",
  autoFocus = false,
  className = "",
  children,
}: HeadingProps) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const Tag = as;
  const classes = [
    styles.heading,
    styles[size],
    align === "center" ? styles.center : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag ref={ref} id={id} lang={lang} tabIndex={autoFocus ? -1 : undefined} className={classes}>
      {children}
    </Tag>
  );
}
