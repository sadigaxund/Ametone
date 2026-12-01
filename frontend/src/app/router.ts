import { useCallback, useSyncExternalStore } from "react";

export type ViewId = "download" | "library" | "stats" | "settings" | "kit";

export interface Route {
  view: ViewId;
  /** Remaining path segments, e.g. `#/library/edit/12` => ["edit", "12"]. */
  rest: string[];
}

const KNOWN: ViewId[] = ["download", "library", "stats", "settings", ...(import.meta.env.DEV || import.meta.env.VITE_KIT ? (["kit"] as const) : [])];

function parse(hash: string): Route {
  const [first = "", ...rest] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  // The app opens on the Library (App falls back to Download where there is no library).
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

export function useRoute(): Route & { go: (path: string) => void } {
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  const go = useCallback((path: string) => navigate(path), []);
  const route = parse(hash);
  return { ...route, go };
}
