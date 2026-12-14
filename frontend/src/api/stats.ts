import { apiGet } from "./client";

export type StatsRange = "week" | "month" | "year" | "all";

export interface TopRow { name: string; seconds: number; plays: number; id?: number; track_id?: string; sub?: string }
export interface IdList { key: string; label: string; count: number; ids: number[] }
export interface Story {
  key: string;
  kind: string;
  icon: string;
  /** The highlighted part of the big line (white), then the rest (72% white). */
  hi: string;
  rest: string;
  detail: string;
  /** `hi` cut for small cards ("…"). */
  short_hi: string;
  ids: number[];
}
export interface FirstSound { median: number | null; slow: number | null; n: number }

export interface Stats {
  range: StatsRange;
  listening: { seconds: number; plays: number; streak: number; best_streak: number; tracks: number; prev_seconds: number | null; prev_plays: number | null };
  /** Background Sound heard in the range; its most heard mix id. */
  ambience?: { seconds: number; prev_seconds: number | null; top_mix: string | null };
  /** [YYYY-MM-DD, minutes] for the last year (days without listening are left out). */
  calendar: [string, number][];
  /** 7 x 24 minutes, Monday first. */
  hours: number[][];
  top: { tracks: TopRow[]; artists: TopRow[]; albums: TopRow[]; genres: TopRow[] };
  lists: IdList[];
  library: {
    tracks: number; seconds: number; bytes: number; artists: number;
    formats: { name: string; bytes: number }[];
    added: { month: string; count: number }[];
    decades: { name: string; count: number }[];
    genres: { name: string; count: number }[];
    missing: IdList[];
  };
  storage: {
    sources: Record<"device" | "ssd" | "hdd" | "compact", number>;
    wakeups: number;
    first_sound: Record<"device" | "ssd" | "hdd" | "compact", FirstSound>;
    streamed: { month: string; bytes: number }[];
    device_hit_rate: number | null;
    compact_saved: number;
    preview_reuse: number | null;
    /** Preview chunks asked for: already rendered, or rendered then (absent on an older server). */
    preview?: { reused: number; rendered: number };
  };
  stories: Story[];
  /** The stats file could not be read: when, the name it was kept under, and the day of the copy that went on. */
  notice?: { at: string; kept_as: string | null; restored: string | null } | null;
}

export const statsKey = (range: StatsRange) => ["stats", range] as const;
export const getStats = (range: StatsRange) => apiGet<Stats>(`/stats?range=${range}`);
