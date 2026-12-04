import { useOffline } from "@/features/offline/store";
import type { LibraryItem } from "@/api";
import type { Stat } from "./ListHeader";

/** "18 h 40 min", "42 min". */
export function fmtTotal(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

export function fmtSize(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

/** Stat cards of a list header (U1): Tracks, Length, and Size, Plays, Listened when known. */
export function useListStats(tracks: LibraryItem[]): Stat[] {
  const sizes = useOffline((s) => s.sizes);
  const secs = tracks.reduce((t, it) => t + (it.duration || 0), 0);
  const bytes = tracks.reduce((t, it) => t + (sizes[it.id] ?? 0), 0);
  const plays = tracks.reduce((t, it) => t + (it.play_count || 0), 0);
  const heard = tracks.reduce((t, it) => t + (it.listened || 0), 0);
  return [
    { label: "Tracks", value: String(tracks.length) },
    { label: "Length", value: secs ? fmtTotal(secs) : "" },
    { label: "Size", value: bytes ? fmtSize(bytes) : "" },
    { label: "Plays", value: plays ? String(plays) : "" },
    { label: "Listened", value: heard >= 60 ? fmtTotal(heard) : "" },
  ];
}
