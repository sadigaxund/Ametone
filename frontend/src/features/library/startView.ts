// Which Library view opens with the app (and behind the logo): anything in the Library's sidebar except Shared lists
// (Browse, Favorites, On This Device, Unresolved, a phone folder, a playlist, a pinned group). This device only.
// Applied when the app opens on the Library, never to a click on Browse, which must still reach Browse.
import { create } from "zustand";
import { paths } from "./route";

const KEY = "ametone.libraryStart";
/** "all" | "favorites" | "offline" | "unresolved" | "playlist:<id>" | "folder:<key>" | "pin:<field>\u0000<value>";
 *  "browse" (before 2026-12-04) reads as "all". */
export type StartView = string;

const read = (): StartView => {
  try {
    return localStorage.getItem(KEY) || "all";
  } catch {
    return "all";
  }
};

export const useStartView = create<{ view: StartView }>(() => ({ view: read() }));

export function setStartView(view: StartView) {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    /* private mode: this session only */
  }
  useStartView.setState({ view });
}

export function startHash(view: StartView): string {
  const p =
    view === "favorites" ? paths.favorites
    : view === "offline" ? paths.offline
    : view === "unresolved" ? paths.unresolved
    : view.startsWith("playlist:") ? paths.playlist(view.slice(9))
    : view.startsWith("folder:") ? paths.folder(view.slice(7))
    : view.startsWith("pin:") ? paths.facet(...(view.slice(4).split("\u0000") as [string, string]))
    : paths.all;
  return `#/${p}`;
}

/** At launch: an app opening on the plain Library goes to the chosen view instead. */
export function applyStartView() {
  const h = window.location.hash;
  if (h === "" || h === "#" || h === "#/" || h === "#/library") {
    const to = startHash(read());
    if (to !== "#/library") history.replaceState(null, "", window.location.pathname + window.location.search + to);
  }
}
