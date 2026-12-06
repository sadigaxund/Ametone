import { memo, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PageScope, pageScope, type PageScopeValue, type ViewId } from "./router";

/** Pages kept alive once visited: Library, Stats and Settings. Import is made fresh each time (its preview must not
 *  keep playing out of sight); the kit is a development page. */
const KEPT: ViewId[] = ["library", "stats", "settings"];

/**
 * One kept page. It re-renders only from its own state, never because the shell did (each switch re-renders the
 * shell; the hidden pages' elements were made anew and React rendered every kept page again).
 */
const Page = memo(
  function Page({ scope, render }: { scope: PageScopeValue; render: () => ReactNode }) {
    return <PageScope.Provider value={scope}>{render()}</PageScope.Provider>;
  },
  (a, b) => a.scope === b.scope,
);

/**
 * The main pages. Once visited, Library, Stats and Settings stay built and are only hidden while another page shows,
 * so a switch shows a page instead of building it (building one took 50-100 ms on a phone: a stutter, owner
 * 2026-12-06). A hidden page keeps the address it last had (PageScope) and each page its own scroll position.
 */
export function KeptPages({ view, pages }: { view: ViewId; pages: Partial<Record<ViewId, () => ReactNode>> }) {
  const [seen, setSeen] = useState<ViewId[]>([]);
  if (KEPT.includes(view) && !seen.includes(view)) setSeen([...seen, view]);
  const [scopes] = useState(() => {
    const m = new Map<ViewId, PageScopeValue>();
    return (v: ViewId) => m.get(v) ?? (m.set(v, pageScope(v)), m.get(v)!);
  });
  const scrolls = useRef(new Map<ViewId, number>());
  const shown = useRef(view);

  // Leaving a page keeps its scroll; coming back puts it back (a page seen for the first time starts at the top).
  useLayoutEffect(() => {
    const was = shown.current;
    if (was === view) return;
    // The pages scroll inside <main> (the body does not scroll).
    const main = document.getElementById("app-main");
    scrolls.current.set(was, main?.scrollTop ?? 0);
    shown.current = view;
    main?.scrollTo({ top: scrolls.current.get(view) ?? 0 });
  }, [view]);

  return (
    <>
      {seen.map((v) => (
        <div key={v} hidden={v !== view} inert={v !== view}>
          <Page scope={scopes(v)} render={pages[v] ?? (() => null)} />
        </div>
      ))}
      {!KEPT.includes(view) && pages[view]?.()}
    </>
  );
}
