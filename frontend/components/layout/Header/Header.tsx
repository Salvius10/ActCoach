import type { ReactNode } from "react";
import { APP_COPY } from "@/constants";
import { BrandMarkIcon } from "@/components/ui";
import styles from "./Header.module.css";

interface HeaderProps {
  onBrandClick: () => void;
  children?: ReactNode;
}

export function Header({ onBrandClick, children }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <button
          type="button"
          onClick={onBrandClick}
          className={styles.brand}
          aria-label={`${APP_COPY.brand} home`}
        >
          <span className={styles.brandIcon}>
            <BrandMarkIcon className="h-full w-full" />
          </span>
          <span className={styles.brandName}>{APP_COPY.brand}</span>
        </button>
        {children && <div className={styles.actions}>{children}</div>}
      </div>
    </header>
  );
}
