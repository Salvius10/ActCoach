"use client";

import { APP_COPY, LANGUAGES, getLanguageOption } from "@/constants";
import type { LanguageCode } from "@/types";
import { ChevronDownIcon } from "@/components/ui";
import { useLanguageDropdown } from "./useLanguageDropdown";
import styles from "./LanguageDropdown.module.css";

interface LanguageDropdownProps {
  value: LanguageCode;
  onChange: (language: LanguageCode) => void;
}

export function LanguageDropdown({ value, onChange }: LanguageDropdownProps) {
  const { open, toggle, close, containerRef } = useLanguageDropdown();
  const current = getLanguageOption(value);

  return (
    <div ref={containerRef} className={styles.wrapper}>
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${APP_COPY.languageLabel}: ${current.name}`}
        className={styles.trigger}
      >
        <span lang={current.htmlLang}>{current.native}</span>
        <ChevronDownIcon className="h-3.5 w-3.5" />
      </button>

      {open && (
        <ul role="listbox" aria-label={APP_COPY.languageLabel} className={styles.menu}>
          {LANGUAGES.map((option) => {
            const selected = option.code === value;
            return (
              <li key={option.code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.code);
                    close();
                  }}
                  className={`${styles.option} ${selected ? styles.active : ""}`.trim()}
                >
                  <span lang={option.htmlLang}>{option.native}</span>
                  {option.native !== option.name && (
                    <span className={styles.secondary}>{option.name}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
