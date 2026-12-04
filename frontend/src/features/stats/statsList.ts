import { create } from "zustand";
import { navigate } from "@/app/router";

export interface StatsList {
  title: string;
  /** Icon name of the story or list it came from (see stories/look.ts). */
  icon: string;
  ids: number[];
  /** Line under the title, e.g. "Not played in 90 days". */
  detail: string;
  /** The Stats section it came from, the header's breadcrumb: "Stats › Lists". */
  section: string;
}

/** The list a story or a Stats row opened. Forgotten when the Library leaves it, unless saved as a playlist. */
export const useStatsList = create<{ list: StatsList | null }>(() => ({ list: null }));

export function openStatsList(list: StatsList) {
  useStatsList.setState({ list });
  navigate("library/stats");
}

if (typeof window !== "undefined") {
  window.addEventListener("hashchange", () => {
    if (!window.location.hash.startsWith("#/library/stats") && useStatsList.getState().list) useStatsList.setState({ list: null });
  });
}
