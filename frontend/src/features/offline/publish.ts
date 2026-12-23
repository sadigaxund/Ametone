import { aheadReady } from "./ahead";
import { pictureBytes } from "./pictureStore";
import type { Plan } from "./plan";
import { useOffline, type TrackStatus } from "./store";

/** What the pictures of the stored tracks take; it counts with the tracks. */
let pictures = { kept: 0, auto: 0 };
export async function countPictures(plan: Plan) {
  const now = await pictureBytes(plan.entries.filter((e) => e.origin === "kept").map((e) => e.item)), was = pictures;
  pictures = now;
  const { usage, patch } = useOffline.getState();
  patch({ usage: { kept: usage.kept - was.kept + now.kept, auto: usage.auto - was.auto + now.auto } });
}

/** Rebuild the per-track and per-item status from the plan and what is on disk. */
export function publish(plan: Plan, have: Map<string, { have: number; complete: boolean }>) {
  const byTrack: Record<number, TrackStatus> = {};
  aheadReady.clear();
  const usage = { ...pictures };
  for (const e of plan.entries) {
    if (e.origin === "ahead") { // play-ahead copies are the player's, not shown as kept
      if (have.get(e.base)?.complete) aheadReady.add(e.item.id);
      continue;
    }
    const f = have.get(e.base);
    const complete = !!f?.complete;
    byTrack[e.item.id] = { state: complete ? "stored" : "downloading", origin: e.origin, progress: e.size ? Math.min(1, (f?.have ?? 0) / e.size) : 0 };
    if (complete) usage[e.origin] += e.size;
  }
  for (const id of plan.local) byTrack[id] = { state: "stored", origin: "folder", progress: 1 };
  for (const id of plan.waiting) byTrack[id] ??= { state: "waiting", origin: "kept", progress: 0 };
  const kept: Record<string, { stored: number; total: number; waiting: number; bytes: number; ids: number[] }> = {};
  for (const [key, st] of Object.entries(plan.keptStats)) {
    kept[key] = { stored: st.ids.filter((id) => byTrack[id]?.state === "stored").length, total: st.ids.length, waiting: st.waiting, bytes: st.bytes, ids: st.ids };
  }
  useOffline.getState().patch({ known: true, byTrack, usage, kept, missingBytes: plan.missingBytes });
}
