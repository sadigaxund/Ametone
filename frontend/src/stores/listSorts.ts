// Each list keeps its own sort order, on this device and per account: picking one in a playlist leaves the others alone.
import { create } from "zustand";
import { GUEST } from "@/app/guest";
import { useConfig } from "@/app/configStore";
import { useRoute } from "@/app/router";

export interface ListSort {
  /** `null` = the list's own default (Last Changed; a playlist's own order). */
  field: string | null;
  /** -1 descending (the default), 1 ascending. */
  dir: 1 | -1;
}

const KEY = "ametone.listSorts";
const MAX = 500; // lists remembered; the ones picked longest ago go first
const NONE: ListSort = { field: null, dir: -1 };

function read(): Record<string, ListSort> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, ListSort>) : {};
  } catch {
    return {};
  }
}

const useSorts = create<{ lists: Record<string, ListSort> }>(() => ({ lists: read() }));

const keyOf = (path: string) => `${useConfig.getState().config?.auth?.user?.id ?? ""}:${path}`;
/** What another list is sorted by, by its address; null is its own default. */
export const sortedBy = (path: string) => useSorts.getState().lists[keyOf(path)]?.field ?? null;

/** The sort of the list on screen (its address names it) and how to change it. */
export function useListSort(): ListSort & { set: (p: Partial<ListSort>) => void } {
  const { view, rest } = useRoute();
  const user = useConfig((s) => s.config?.auth?.user?.id ?? "");
  const key = GUEST ? `guest:${location.pathname}` : `${user}:${[view, ...rest].join("/")}`;
  const sort = useSorts((s) => s.lists[key]) ?? NONE;
  const set = (p: Partial<ListSort>) => {
    const { [key]: was = NONE, ...others } = useSorts.getState().lists;
    const lists = Object.fromEntries([...Object.entries(others), [key, { ...was, ...p }]].slice(-MAX)) as Record<string, ListSort>;
    useSorts.setState({ lists });
    try {
      localStorage.setItem(KEY, JSON.stringify(lists));
    } catch {
      /* private mode: this session only */
    }
  };
  return { field: sort.field, dir: sort.dir, set };
}
