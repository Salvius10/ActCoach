import type { ReactNode } from "react";
import styles from "./PageContainer.module.css";

interface PageContainerProps {
  className?: string;
  children: ReactNode;
}

export function PageContainer({ className = "", children }: PageContainerProps) {
  return <main className={`${styles.container} ${className}`.trim()}>{children}</main>;
}
