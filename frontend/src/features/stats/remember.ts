// The Stats tab's own choices (range, Top's kind) are kept in this browser, so the tab opens as it was left.
import { useState } from "react";

export function useRemembered<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const v = localStorage.getItem(`ametone.stats.${key}`) as T | null;
      return v && allowed.includes(v) ? v : fallback;
    } catch {
      return fallback;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(`ametone.stats.${key}`, v);
    } catch {
      /* private mode: kept for this visit only */
    }
  };
  return [value, set];
}
