import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

export type ViewId = "import" | "library" | "stats" | "settings" | "kit";

export interface Route {
  view: ViewId;
  /** Remaining path segments, e.g. `#/library/edit/12` => ["edit", "12"]. */
  rest: string[];
}

const KNOWN: ViewId[] = ["import", "library", "stats", "settings", ...(import.meta.env.DEV || import.meta.env.VITE_KIT ? (["kit"] as const) : [])];

function parse(hash: string): Route {
  const [given = "", ...rest] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const first = given === "download" ? "import" : given; // the tab's name before source plugins
  // The app opens on the Library (App falls back to Import where there is no library).
  const view = KNOWN.find((v) => v === first) ?? "library";
  return { view, rest: KNOWN.includes(first as ViewId) ? rest.map(decodeURIComponent) : [] };
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

const getHash = () => window.location.hash;

export function navigate(path: string) {
  const next = `#/${path.replace(/^#?\/?/, "")}`;
  if (window.location.hash !== next) window.location.hash = next;
}

/**
 * A page kept alive while another one shows (App): inside it, useRoute answers with the last route the page itself
 * had, so a hidden Library does not follow #/settings back to its main list. `last` is filled while it shows.
 */
export interface PageScopeValue {
  view: ViewId;
  /** The address as this page sees it: the live one while it shows, the last one it had while hidden. */
  hash(): string;
}
export const PageScope = createContext<PageScopeValue | null>(null);

/**
 * A scope for one kept page (KeptPages). While hidden its address stands still, so the page neither follows other
 * pages' addresses nor re-renders when they change (a hidden Stats rebuilt its year calendar on every switch).
 */
export function pageScope(view: ViewId): PageScopeValue {
  let last = `#/${view}`;
  return {
    view,
    hash() {
      const now = getHash();
      if (parse(now).view === view) last = now;
      return last;
    },
  };
}

/** A scope standing still at one address: what is inside it stays on that page until it gets another scope. */
export const fixedScope = (view: ViewId, hash: string): PageScopeValue => ({ view, hash: () => hash });

export function useRoute(): Route & { go: (path: string) => void } {
  const scope = useContext(PageScope);
  const hash = useSyncExternalStore(subscribe, scope ? scope.hash : getHash, () => "");
  const go = useCallback((path: string) => navigate(path), []);
  return { ...parse(hash), go };
}
