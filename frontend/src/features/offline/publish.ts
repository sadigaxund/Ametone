import type { LibraryItem } from "@/api";
import { fileBase } from "./names";
import { trackKey } from "@/features/library/filter";
import { trackPart, type Here } from "./here";
import { pictureBytes } from "./pictureStore";
import type { Plan } from "./plan";
import { useOffline, type StoredFile, type TrackStatus, type Why } from "./store";

const keptItems = (plan: Plan, items: LibraryItem[]) => {
  const ids = new Set(Object.values(plan.keptStats).flatMap((s) => s.ids));
  return items.filter((it) => ids.has(it.id));
};
const same = (a: Set<number>, b: Set<number>) => a.size === b.size && [...a].every((x) => b.has(x));

/** What this device has and what is still to come, for every mark, count and grey row. `why`: what keeps downloads from
 *  running now, if anything does; `failed`: files whose last try got no answer. */
export function publish(p: { plan: Plan; items: LibraryItem[]; here: Here; stored: StoredFile[]; why: Why | null; failed: Set<string>; auto: boolean }) {
  const { plan, items, here, stored, why, failed } = p;
  const keptList = keptItems(plan, items);
  const kept = new Set(keptList.map((it) => it.id));
  const have = new Map(stored.map((f) => [f.base, f.have]));
  const byTrack: Record<number, TrackStatus> = {};
  for (const e of plan.entries) {
    if (e.origin === "ahead" || here.has(e.item.id)) continue; // play-ahead copies are the player's, not shown as kept
    const wait = why ?? (failed.has(e.base) ? "server" : null);
    const progress = e.size ? Math.min(1, (have.get(e.base) ?? 0) / e.size) : 0;
    byTrack[e.item.id] = wait ? { state: "waiting", why: wait, origin: e.origin, progress } : { state: "downloading", origin: e.origin, progress };
  }
  for (const [id, reason] of plan.waiting) byTrack[id] = { state: "waiting", why: reason === "space" ? reason : (why ?? reason), origin: "kept", progress: 0 };
  for (const id of here.keys()) if (kept.has(id) || p.auto) byTrack[id] = { state: "stored", origin: kept.has(id) ? "kept" : "auto", progress: 1 };
  for (const id of plan.local) byTrack[id] = { state: "stored", origin: "folder", progress: 1 };
  // Every whole file counts, also one waiting to be replaced; play-ahead copies do not.
  const ahead = new Set(plan.entries.filter((e) => e.origin === "ahead").map((e) => e.base));
  const keptParts = new Set(keptList.map((it) => trackPart(fileBase(trackKey(it), "", "original"))));
  const usage = pictureBytes(keptList);
  for (const f of stored) if (f.complete && !ahead.has(f.base)) usage[keptParts.has(trackPart(f.base)) ? "kept" : "auto"] += f.have;
  const isHere = new Set([...here.keys(), ...plan.local]);
  const lists: ReturnType<typeof useOffline.getState>["kept"] = {};
  for (const [key, st] of Object.entries(plan.keptStats)) {
    lists[key] = { stored: st.ids.filter((id) => isHere.has(id)).length, total: st.ids.length, waiting: st.ids.filter((id) => byTrack[id]?.state === "waiting").length, bytes: st.bytes, ids: st.ids };
  }
  const was = useOffline.getState();
  was.patch({ known: true, here: same(was.here, isHere) ? was.here : isHere, byTrack, usage, kept: lists, missingBytes: plan.missingBytes });
}
