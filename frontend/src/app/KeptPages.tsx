import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { pageScroller } from "./pageScroll";
import { PageScope, pageScope, type PageScopeValue, type ViewId } from "./router";

/** Pages kept alive once visited: Library, Study, Stats and Settings. Import is made fresh each time (its preview must not
 *  keep playing out of sight); the kit is a development page. */
const KEPT: ViewId[] = ["library", "study", "stats", "settings"];

/** One kept page: it re-renders only from its own state, not when the shell does. */
const Page = memo(
  function Page({ scope, render }: { scope: PageScopeValue; render: () => ReactNode }) {
    return <PageScope.Provider value={scope}>{render()}</PageScope.Provider>;
  },
  (a, b) => a.scope === b.scope,
);

/** Library, Study, Stats and Settings stay built once visited and are hidden meanwhile, since building one takes 50-100 ms on a
 *  phone. Each keeps its last address (PageScope) and scroll position. */
export function KeptPages({ view, pages }: { view: ViewId; pages: Partial<Record<ViewId, () => ReactNode>> }) {
  const [seen, setSeen] = useState<ViewId[]>([]);
  if (KEPT.includes(view) && !seen.includes(view)) setSeen([...seen, view]);
  const [scopes] = useState(() => {
    const m = new Map<ViewId, PageScopeValue>();
    return (v: ViewId) => m.get(v) ?? (m.set(v, pageScope(v)), m.get(v)!);
  });
  const scrolls = useRef(new Map<ViewId, number>());
  const shown = useRef(view);

  // Noted as it scrolls: once another page shows, a shorter one has already cut the position.
  useEffect(() => {
    const note = (e: Event) => {
      const at = pageScroller();
      if (e.target === at || e.target === document) scrolls.current.set(shown.current, at.scrollTop);
    };
    window.addEventListener("scroll", note, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", note, { capture: true });
  }, []);

  // Leaving a page keeps its scroll; coming back puts it back (a page seen for the first time starts at the top).
  useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    pageScroller().scrollTo({ top: scrolls.current.get(view) ?? 0, behavior: "instant" });
  }, [view]);

  return (
    <>
      {seen.map((v) => (
        <div key={v} data-page={v} hidden={v !== view} inert={v !== view}>
          <Page scope={scopes(v)} render={pages[v] ?? (() => null)} />
        </div>
      ))}
      {!KEPT.includes(view) && pages[view]?.()}
    </>
  );
}
