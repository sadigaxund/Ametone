// Local stand-in until my-you-eye ships TagInput/AutocompleteInput. Upstream: sadigaxund/my-you-eye#55, sadigaxund/my-you-eye#56
// Shared async-suggestion state: debounced fetch, listbox highlight, open/dismiss.
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";

export type SuggestFn = (query: string) => Promise<string[]>;

export interface UseSuggestOptions {
  query: string;
  suggest?: SuggestFn;
  debounceMs?: number;
  maxSuggestions?: number;
  /** Return false to hide a suggestion (e.g. already selected). */
  accept?: (item: string) => boolean;
}

export function useSuggest({ query, suggest, debounceMs = 150, maxSuggestions = 10, accept }: UseSuggestOptions) {
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(-1);
  const [fetched, setFetched] = useState<string[]>([]);

  // Only fetch while focused: a response landing after blur is never shown.
  useEffect(() => {
    if (!suggest || !focused) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      suggest(query)
        .then((r) => !cancelled && setFetched(r))
        .catch(() => !cancelled && setFetched([]));
    }, debounceMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, suggest, focused, debounceMs]);

  const items = useMemo(() => {
    if (!focused) return [];
    const q = query.trim().toLowerCase();
    return fetched
      .filter((s) => s.toLowerCase() !== q && (accept ? accept(s) : true))
      .slice(0, maxSuggestions);
  }, [fetched, focused, query, accept, maxSuggestions]);

  const open = focused && !dismissed && items.length > 0;
  const activeIndex = open && active < items.length ? active : -1;

  /** Handles ArrowUp/Down/Escape. Returns true when the key was consumed. */
  const navKey = (e: KeyboardEvent): boolean => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (items.length === 0) return false;
      e.preventDefault();
      if (!open) {
        setDismissed(false);
        return true;
      }
      const dir = e.key === "ArrowDown" ? 1 : -1;
      setActive(activeIndex < 0 ? (dir === 1 ? 0 : items.length - 1) : (activeIndex + dir + items.length) % items.length);
      return true;
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setDismissed(true);
      return true;
    }
    return false;
  };

  return {
    items,
    open,
    activeIndex,
    setActive,
    navKey,
    /** Call when the user edits the text: resets highlight and re-opens. */
    touch: () => {
      setActive(-1);
      setDismissed(false);
    },
    close: () => setDismissed(true),
    focus: () => {
      setFocused(true);
      setDismissed(false);
    },
    blur: () => setFocused(false),
  };
}
