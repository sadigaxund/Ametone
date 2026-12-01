import type { LibraryItem, PlaylistDetail } from "@/api";
import { passesChips, trackKey } from "@/features/library/filter";
import { fileBase, type Quality } from "./names";
import type { KeptItem, OfflinePrefs } from "./prefs";

export interface PlanEntry {
  item: LibraryItem;
  quality: Quality;
  origin: "kept" | "auto";
  size: number;
  base: string;
}

export interface Plan {
  /** What should be on this device, in download order (kept first). */
  entries: PlanEntry[];
  /** Kept tracks that do not fit the budget: they keep streaming. */
  waiting: Set<number>;
  /** Per kept item ("kind:key"): its tracks, how many wait, and the bytes they need. */
  keptStats: Record<string, { ids: number[]; waiting: number; bytes: number }>;
  /** Bytes the kept items need beyond the budget. */
  missingBytes: number;
}

export const keptKey = (k: Pick<KeptItem, "kind" | "key">) => `${k.kind}:${k.key}`;

const byPlays = (a: LibraryItem, b: LibraryItem) =>
  (b.play_count || 0) - (a.play_count || 0) || String(b.last_played || "").localeCompare(String(a.last_played || ""));

/** The tracks a kept item stands for, most played first (so a partial fit keeps the ones you play). */
export function resolveKept(k: KeptItem, items: LibraryItem[], playlists: Record<string, PlaylistDetail>): LibraryItem[] {
  const playable = items.filter((it) => it.rel_path && !it.unresolved);
  let list: LibraryItem[] = [];
  if (k.kind === "track") list = playable.filter((it) => String(it.id) === k.key);
  else if (k.kind === "favorites") list = playable.filter((it) => it.favorite);
  else if (k.kind === "album") list = playable.filter((it) => (it.albums?.length ? it.albums : [it.album]).includes(k.key));
  else if (k.kind === "artist") list = playable.filter((it) => it.artists.includes(k.key));
  else {
    const p = playlists[k.key];
    if (p?.kind === "dynamic") list = playable.filter((it) => passesChips(it, p.filters));
    else if (p) {
      const ids = new Set(p.track_ids);
      list = playable.filter((it) => ids.has(trackKey(it)));
    }
  }
  return [...list].sort(byPlays);
}

/**
 * Kept items first, in the order they were kept; a kept track is never dropped for an automatic one. What does not
 * fit waits. Automatic copies (the server's favorites / most played / recent order) only use what is left.
 */
export function makePlan(input: {
  items: LibraryItem[];
  playlists: Record<string, PlaylistDetail>;
  sizes: Record<string, number>;
  autoOrder: number[];
  prefs: OfflinePrefs;
}): Plan {
  const { items, playlists, sizes, autoOrder, prefs } = input;
  const budget = Math.max(0, prefs.budgetGb) * 1024 ** 3;
  const byId = new Map(items.map((it) => [it.id, it]));
  const entries: PlanEntry[] = [];
  const taken = new Set<number>();
  const waiting = new Set<number>();
  const keptStats: Plan["keptStats"] = {};
  let used = 0;
  let missing = 0;
  for (const k of prefs.kept) {
    const quality = k.quality ?? prefs.offlineQuality;
    const stat = { ids: [] as number[], waiting: 0, bytes: 0 };
    keptStats[keptKey(k)] = stat;
    for (const it of resolveKept(k, items, playlists)) {
      stat.ids.push(it.id);
      const size = sizes[it.id] ?? 0;
      stat.bytes += size;
      if (taken.has(it.id)) continue;
      if (waiting.has(it.id) || used + size > budget) {
        if (!waiting.has(it.id)) missing += size;
        waiting.add(it.id);
        stat.waiting++;
        continue;
      }
      taken.add(it.id);
      used += size;
      entries.push({ item: it, quality, origin: "kept", size, base: fileBase(it.id, it.updated_at, quality) });
    }
  }
  if (prefs.autoCopies) {
    for (const id of autoOrder) {
      const it = byId.get(id);
      const size = sizes[id];
      if (!it || size == null || taken.has(id) || waiting.has(id) || used + size > budget) continue;
      taken.add(id);
      used += size;
      entries.push({ item: it, quality: prefs.offlineQuality, origin: "auto", size, base: fileBase(id, it.updated_at, prefs.offlineQuality) });
    }
  }
  return { entries, waiting, keptStats, missingBytes: missing };
}
