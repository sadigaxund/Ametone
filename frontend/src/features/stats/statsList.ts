import { create } from "zustand";
import { navigate, step } from "@/app/router";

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

const HERE = "#/library/stats";
/** The list noted in this page's history entry, so Back and a reload show it again. */
const noted = () => (typeof window !== "undefined" && window.location.hash.startsWith(HERE) ? ((step()?.statsList as StatsList | undefined) ?? null) : null);

/** The list a story or a Stats row opened. Forgotten when the Library leaves it, unless saved as a playlist. */
export const useStatsList = create<{ list: StatsList | null }>(() => ({ list: noted() }));

export function openStatsList(list: StatsList) {
  useStatsList.setState({ list });
  navigate("library/stats", { statsList: list });
}

if (typeof window !== "undefined") {
  window.addEventListener("hashchange", () => {
    const list = window.location.hash.startsWith(HERE) ? (noted() ?? useStatsList.getState().list) : null;
    if (list !== useStatsList.getState().list) useStatsList.setState({ list });
  });
}
