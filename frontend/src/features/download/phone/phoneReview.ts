// Review One by One for files on this phone (owner, 2026-12-08, mock S1): several picked in This Phone search open in
// Import's editor one after another, "Reviewing 2 of 5"; Skip or a finished Save opens the next, Cancel ends it.
import { create } from "zustand";
import type { ScannedFile } from "@/api/local/native";
import { toastInfo } from "@/app/toast";
import { openPhoneFile } from "./phoneImport";

type File = Pick<ScannedFile, "uri" | "name">;

export const usePhoneReview = create<{ files: File[]; at: number }>(() => ({ files: [], at: 0 }));

export const phoneReviewing = () => usePhoneReview.getState().files.length > 0;

export function endPhoneReview() {
  usePhoneReview.setState({ files: [], at: 0 });
}

export async function startPhoneReview(files: File[]) {
  if (!files.length) return;
  usePhoneReview.setState({ files, at: 0 });
  await openPhoneFile(files[0]!);
}

/** The next file (after Skip or a finished Save); the review ends after the last one. */
export async function nextPhoneFile() {
  const { files, at } = usePhoneReview.getState();
  if (!files.length) return;
  if (at + 1 >= files.length) {
    endPhoneReview();
    toastInfo("Review finished", `${files.length} file${files.length === 1 ? "" : "s"} looked at.`);
    return;
  }
  usePhoneReview.setState({ at: at + 1 });
  await openPhoneFile(files[at + 1]!);
}

/** "Reviewing 2 of 5", or null outside a review. */
export const usePhoneReviewPlace = () => {
  const n = usePhoneReview((s) => s.files.length);
  const at = usePhoneReview((s) => s.at);
  return n ? { at: at + 1, n } : null;
};
