// Review One by One (owner, 2026-12-08, mock S1): several picked files (This Phone search) or plugin results open in
// Import's editor one after another, "Reviewing 2 of 5"; Skip or a finished Save opens the next, Cancel ends it.
// Skipped and unreached ones go to Unresolved (docs/plan.md 30).
import { create } from "zustand";
import type { SourceSearchResult } from "@/api";
import type { ScannedFile } from "@/api/local/native";
import { toastInfo } from "@/app/toast";
import { importPhoneFiles, openPhoneFile } from "./phone/phoneImport";
import { importLinks } from "./source/importLinks";
import { runSearch } from "./source/actions";

type File = Pick<ScannedFile, "uri" | "name">;
export type ReviewItem = { file: File } | { link: SourceSearchResult };

export const useReview = create<{ items: ReviewItem[]; at: number }>(() => ({ items: [], at: 0 }));

export const reviewing = () => useReview.getState().items.length > 0;

export function endReview() {
  useReview.setState({ items: [], at: 0 });
}

const open = (it: ReviewItem) => ("file" in it ? openPhoneFile(it.file) : runSearch(it.link.url));

/** Into Unresolved, saying nothing (a skip, a cancel). */
async function later(items: ReviewItem[]) {
  const files = items.flatMap((it) => ("file" in it ? [it.file] : []));
  const links = items.flatMap((it) => ("link" in it ? [it.link] : []));
  if (files.length) await importPhoneFiles(files, true, true);
  if (links.length) await importLinks(links, true, true);
}

export async function startReview(items: ReviewItem[]) {
  if (!items.length) return;
  useReview.setState({ items, at: 0 });
  await open(items[0]!);
}

/** Skip: the item goes to Unresolved, then the next one opens. */
export async function skipReviewItem() {
  const { items, at } = useReview.getState();
  const it = items[at];
  if (it) await later([it]);
  await nextReviewItem();
}

/** Cancel: the review ends and the item open now and those not reached go to Unresolved. */
export async function cancelReview() {
  const { items, at } = useReview.getState();
  endReview();
  if (items.length) await later(items.slice(at));
}

/** The next item (after Skip or a finished Save); the review ends after the last one. */
export async function nextReviewItem() {
  const { items, at } = useReview.getState();
  if (!items.length) return;
  if (at + 1 >= items.length) {
    endReview();
    const n = items.length;
    toastInfo(`Review finished, ${n} ${items.some((it) => "link" in it) ? "track" : "file"}${n === 1 ? "" : "s"} looked at`);
    return;
  }
  useReview.setState({ at: at + 1 });
  await open(items[at + 1]!);
}

/** "Reviewing 2 of 5", or null outside a review. */
export const useReviewPlace = () => {
  const n = useReview((s) => s.items.length);
  const at = useReview((s) => s.at);
  return n ? { at: at + 1, n } : null;
};
