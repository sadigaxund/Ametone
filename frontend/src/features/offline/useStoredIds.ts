import { useOffline } from "./store";

/** Ids of the tracks whole on this device. The set changes only when they do, not with a download's progress. */
export const useStoredIds = (): Set<number> => useOffline((s) => s.here);
/** Does this track play from this device? Told from the files alone. */
export const isHere = (id: number) => useOffline.getState().here.has(id);
