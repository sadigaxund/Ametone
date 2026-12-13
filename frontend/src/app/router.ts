import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import { isPhoneLibrary } from "@/api/server";
import { overlayMark } from "@/util/useBackToClose";
import { APP_BUILD } from "./appBuild";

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
  // A server track's editor is Import's, at the track's own address (IMP-40). The phone's tracks keep the Library's.
  if (view === "library" && rest[0] === "edit" && Number(rest[1]) > 0 && !APP_BUILD && !isPhoneLibrary()) return { view: "import", rest };
  return { view, rest: KNOWN.includes(first as ViewId) ? rest.map(decodeURIComponent) : [] };
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

const getHash = () => window.location.hash;

const toHash = (path: string) => `#/${path.replace(/^#?\/?/, "")}`;
/** An address without a page opens the Library. */
const plain = (hash: string) => (hash === "" || hash === "#" || hash === "#/" ? "#/library" : hash);

/** What a history entry keeps besides its address: where it was opened from, and what its page wants back. */
type Step = { from?: string; [key: string]: unknown } | null;
export const step = () => history.state as Step;

// The browser itself adds or replaces the entry, so `hashchange` and `popstate` come as for a link; then its notes.
const add = (hash: string) => { window.location.hash = hash; };
const swap = (hash: string) => window.location.replace(hash);

/**
 * Go to a page because of a press: one new step in the browser history (docs/spec/navigation.md). From an open sheet
 * the page takes the sheet's own entry, so Back goes to what was under it. `keep`: what the page needs to show itself
 * again after Back or a reload.
 */
export function navigate(path: string, keep?: Record<string, unknown>) {
  const next = toHash(path), now = plain(getHash());
  if (now === next) {
    if (keep) history.replaceState({ ...step(), ...keep }, "");
    return;
  }
  if (overlayMark()) swap(next);
  else add(next);
  history.replaceState({ ...keep, from: now }, "");
}

/** Go to a page without a press (an old address, a page that is gone, the next track of a review): no new step. */
export function replaceWith(path: string) {
  const next = toHash(path), from = step()?.from;
  if (getHash() === next) return;
  swap(next);
  history.replaceState({ from }, "");
}

/** The page this one was opened from, or null (a typed address, a link outside the app). */
export const openedFrom = (): string | null => step()?.from?.replace(/^#\//, "") ?? null;

/**
 * Close a page: back to `path` without a new step. Opened from there, that is a step back; else the address is
 * replaced. Resolves when the page has changed.
 */
export function closeTo(path: string): Promise<void> {
  const next = toHash(path);
  if (plain(getHash()) === next) return Promise.resolve();
  const back = step()?.from === next;
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", done);
      if (back && plain(getHash()) !== next) replaceWith(path); // nothing behind it, or another page than noted
      resolve();
    };
    const timer = setTimeout(done, 500);
    window.addEventListener("hashchange", done);
    if (back) history.back();
    else replaceWith(path);
  });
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
