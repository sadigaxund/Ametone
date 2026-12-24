import type { LibraryItem } from "@/api";
import { trackKey } from "@/features/library/filter";
import { trackPart } from "./here";
import { fileBase, otherQuality } from "./names";
import type { Plan } from "./plan";
import { removeStored, type StoredFile } from "./store";

/** Delete what does not belong on this device any more. A whole copy goes only when `sure`: the user's choice or the
 *  server's own answers say so, and none is missing or disagrees. */
export async function dropUnwanted(plan: Plan, stored: StoredFile[], items: LibraryItem[], sure: boolean): Promise<void> {
  const wanted = new Set(plan.entries.map((e) => e.base));
  // A track whose file is not found on the server keeps its copy here: it may be the only one left.
  const lost = new Set(items.filter((t) => t.missing).map((t) => trackPart(fileBase(trackKey(t), "", "original"))));
  // A kept track of unknown size is not in the plan yet, but it is kept.
  const unknown = new Set(items.filter((t) => plan.waiting.get(t.id) === "server").map((t) => trackPart(fileBase(trackKey(t), "", "original"))));
  for (const f of stored) {
    if (wanted.has(f.base) || unknown.has(trackPart(f.base))) continue;
    if (f.complete) {
      if (!sure || lost.has(trackPart(f.base))) continue;
      // A quality change keeps the old copy, which plays meanwhile, until the new one is complete.
      const next = otherQuality(f.base);
      if (wanted.has(next) && !stored.some((s) => s.base === next && s.complete)) continue;
    }
    await removeStored(f.base);
  }
}
