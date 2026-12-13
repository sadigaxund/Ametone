import { Check, SkipForward, X } from "lucide-react";
import { Button } from "my-you-eye";
import { replaceWith } from "@/app/router";
import { paths } from "@/features/library/route";
import { useEditTrack } from "@/stores/editTrack";
import { endReview, nextInReview, useReviewQueue } from "@/stores/reviewQueue";
import { closeEdit, leaveEdit, saveEdit } from "../edit/editMode";

/**
 * The bar's buttons while a library track is open in the editor (IMP-40), the same in Import's bar and the phone
 * editor's: Cancel goes back to where Edit was pressed, Save writes the changes. Review One by One (mock I3): Skip and
 * Save move to the next picked track.
 */
export function EditButtons({ className = "" }: { className?: string }) {
  const editSaving = useEditTrack((s) => s.saving);
  const editLoading = useEditTrack((s) => !!s.editing?.loading); // opened at once, the original still loading
  const reviewAt = useReviewQueue((s) => s.at);
  const reviewN = useReviewQueue((s) => s.ids.length);
  const review = reviewN ? { at: reviewAt + 1, n: reviewN } : null;
  const next = () => {
    const away = !window.location.hash.startsWith("#/library/edit/"); // the page was left while it saved
    const id = away ? null : nextInReview();
    if (away) endReview();
    if (id == null) return void closeEdit(useReviewQueue.getState().back);
    leaveEdit();
    replaceWith(paths.edit(id));
  };
  return (
    <>
      {review && <span className="shrink-0 text-sm text-muted" aria-live="polite">Reviewing {review.at} of {review.n}</span>}
      <Button type="button" variant="secondary" size="sm" className={className} disabled={editSaving} onClick={() => { endReview(); void closeEdit(); }}>
        <X aria-hidden /> Cancel
      </Button>
      {review && (
        <Button type="button" variant="secondary" size="sm" className={className} disabled={editSaving} onClick={next}>
          <SkipForward aria-hidden /> Skip
        </Button>
      )}
      <Button type="button" size="sm" className={className} loading={editSaving} disabled={editLoading} onClick={() => void saveEdit().then((ok) => ok && (review ? next() : void closeEdit()))}>
        <Check aria-hidden /> Save
      </Button>
    </>
  );
}
