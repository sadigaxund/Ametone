// Which Library view opens with the app (and behind the logo): All Tracks, Favorites, Browse or a playlist. This
// device only. Applied when the app opens on the Library, never to a click on All, which must still reach All.
import { create } from "zustand";
import { paths } from "./route";

const KEY = "ametone.libraryStart";
/** "all" | "favorites" | "browse" | "playlist:<id>" */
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

export const startHash = (view: StartView): string =>
  "#/" +
  (view === "favorites" ? paths.favorites : view === "browse" ? paths.browse : view.startsWith("playlist:") ? paths.playlist(view.slice(9)) : paths.all);

/** At launch: an app opening on the plain Library goes to the chosen view instead. */
export function applyStartView() {
  const h = window.location.hash;
  if (h === "" || h === "#" || h === "#/" || h === "#/library") {
    const to = startHash(read());
    if (to !== "#/library") history.replaceState(null, "", window.location.pathname + window.location.search + to);
  }
}
