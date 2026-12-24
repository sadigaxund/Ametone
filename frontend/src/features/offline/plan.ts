import { audioVersion, type LibraryItem, type PlaylistDetail } from "@/api";
import { itemsForFacet } from "@/features/library/browse/facets";
import { dynamicTracks } from "@/features/library/filter";
import { fileBase, type Quality } from "./names";
import type { KeptItem, OfflinePrefs } from "./prefs";
import { trackKey } from "@/util/trackKey";

export interface PlanEntry {
  item: LibraryItem;
  quality: Quality;
  /** "ahead": a play-ahead copy (ahead.ts), never shown as kept. */
  origin: "kept" | "auto" | "ahead";
  size: number;
  base: string;
}

export interface Plan {
  /** What should be on this device, in download order (kept first). */
  entries: PlanEntry[];
  /** Kept tracks that cannot come now: no room in the budget, or the server has not said how large they are. */
  waiting: Map<number, "space" | "server">;
  /** Per kept item ("kind:key"): its tracks and the bytes they need. */
  keptStats: Record<string, { ids: number[]; bytes: number }>;
  /** Bytes the kept items need beyond the budget. */
  missingBytes: number;
  /** Tracks already on this device as the phone's own files (uploaded from it): never downloaded. */
  local: Set<number>;
}

export const keptKey = (k: Pick<KeptItem, "kind" | "key">) => `${k.kind}:${k.key}`;

const byPlays = (a: LibraryItem, b: LibraryItem) =>
  (b.play_count || 0) - (a.play_count || 0) || String(b.last_played || "").localeCompare(String(a.last_played || ""));

/** The tracks a kept item stands for, most played first (so a partial fit keeps the ones you play). */
export function resolveKept(k: KeptItem, items: LibraryItem[], playlists: Record<string, PlaylistDetail>): LibraryItem[] {
  const playable = items.filter((it) => it.rel_path && !it.unresolved);
  let list: LibraryItem[] = [];
  if (k.kind === "track") list = playable.filter((it) => trackKey(it) === k.key);
  else if (k.kind === "favorites") list = playable.filter((it) => it.favorite);
  else if (k.kind === "album") list = playable.filter((it) => (it.albums?.length ? it.albums : [it.album]).includes(k.key));
  else if (k.kind === "artist") list = playable.filter((it) => it.artists.includes(k.key));
  else if (k.kind === "group") list = itemsForFacet(playable, ...(k.key.split("\u0000") as [string, string]));
  else {
    const p = playlists[k.key];
    if (p?.kind === "dynamic") list = dynamicTracks(playable, p.filters, p.sort); // kept offline: what the playlist shows
    else if (p) {
      const ids = new Set(p.track_ids);
      list = playable.filter((it) => ids.has(trackKey(it)));
    }
  }
  return [...list].sort(byPlays);
}

/** Kept items first, in the order they were kept; what does not fit waits. Automatic copies only use the space that is
 *  left. */
export function makePlan(input: {
  items: LibraryItem[];
  playlists: Record<string, PlaylistDetail>;
  /** Bytes per track id; one that is not known yet is not downloaded. */
  sizes: Record<string, number | undefined>;
  /** Sizes of Compact copies already made; others are estimated from the duration (160 kbps). */
  compactSizes?: Record<string, number | undefined>;
  autoOrder: number[];
  prefs: OfflinePrefs;
  /** Is this track on the phone as its own file? */
  onPhone?: (it: LibraryItem) => boolean;
  /** Play-ahead tracks (ahead.ts), in the quality the player streams: first in line, outside the budget (four at most). */
  ahead?: number[];
  aheadQuality?: Quality;
}): Plan {
  const { items, playlists, sizes, compactSizes = {}, autoOrder, prefs, onPhone, ahead = [], aheadQuality = "original" } = input;
  const sizeOf = (it: LibraryItem, q: Quality) =>
    q === "compact" ? (compactSizes[it.id] ?? (Math.round((it.duration || 0) * 20000) || undefined)) : sizes[it.id];
  const budget = Math.max(0, prefs.budgetGb) * 1024 ** 3;
  const byId = new Map(items.map((it) => [it.id, it]));
  const entries: PlanEntry[] = [];
  const taken = new Set<number>();
  const waiting: Plan["waiting"] = new Map();
  const keptStats: Plan["keptStats"] = {};
  let used = 0;
  let missing = 0;
  const local = new Set<number>();
  if (onPhone) for (const it of items) if (onPhone(it)) { local.add(it.id); taken.add(it.id); }
  for (const k of prefs.kept) {
    // One quality for everything kept (a per-item choice from older versions is ignored).
    const quality = prefs.offlineQuality;
    const stat = { ids: [] as number[], bytes: 0 };
    keptStats[keptKey(k)] = stat;
    for (const it of resolveKept(k, items, playlists)) {
      stat.ids.push(it.id);
      if (local.has(it.id)) continue;
      const size = sizeOf(it, quality);
      stat.bytes += size ?? 0;
      if (taken.has(it.id) || waiting.has(it.id)) continue;
      if (size === undefined) {
        waiting.set(it.id, "server");
        continue;
      }
      if (used + size > budget) {
        missing += size;
        waiting.set(it.id, "space");
        continue;
      }
      taken.add(it.id);
      used += size;
      entries.push({ item: it, quality, origin: "kept", size, base: fileBase(trackKey(it), audioVersion(it), quality) });
    }
  }
  if (prefs.autoCopies) {
    for (const id of autoOrder) {
      const it = byId.get(id);
      const size = it && sizeOf(it, prefs.offlineQuality);
      if (!it || size == null || taken.has(id) || waiting.has(id) || used + size > budget) continue;
      taken.add(id);
      used += size;
      entries.push({ item: it, quality: prefs.offlineQuality, origin: "auto", size, base: fileBase(trackKey(it), audioVersion(it), prefs.offlineQuality) });
    }
  }
  // Play-ahead copies first in the queue: small, and wanted soonest. A track kept or copied anyway needs none (its
  // stored copy plays in either quality).
  const soon: PlanEntry[] = [];
  for (const id of ahead.slice(0, 4)) {
    const it = byId.get(id);
    const size = it && sizeOf(it, aheadQuality);
    if (!it || size == null || taken.has(id)) continue;
    taken.add(id);
    soon.push({ item: it, quality: aheadQuality, origin: "ahead", size, base: fileBase(trackKey(it), audioVersion(it), aheadQuality) });
  }
  return { entries: [...soon, ...entries], waiting, keptStats, missingBytes: missing, local };
}
