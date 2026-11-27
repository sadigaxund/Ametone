import { useSyncExternalStore } from "react";

/** Live `matchMedia` result (false during SSR/tests without matchMedia). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The old mobile breakpoint (style.css `@media (max-width: 900px)`). */
export const MOBILE_QUERY = "(max-width: 900px)";
export const useIsMobile = () => useMediaQuery(MOBILE_QUERY);
