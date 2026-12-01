import { useMemo } from "react";
import { useOffline } from "./store";

/** Ids of tracks fully stored on this device. Re-renders only when that set changes, not on download progress. */
export function useStoredIds(): Set<number> {
  const key = useOffline((s) =>
    Object.entries(s.byTrack)
      .filter(([, t]) => t.state === "stored")
      .map(([id]) => id)
      .join(","),
  );
  return useMemo(() => new Set(key ? key.split(",").map(Number) : []), [key]);
}
