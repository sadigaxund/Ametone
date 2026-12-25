import { Check, SkipForward, X } from "lucide-react";
import { Button } from "my-you-eye";
import { replaceWith } from "@/app/router";
import { paths } from "@/features/library/route";
import { useEditTrack } from "@/stores/editTrack";
import { endReview, nextInReview, useReviewQueue } from "@/stores/reviewQueue";
import { closeEdit, leaveEdit } from "../edit/editMode";
import { saveEdit } from "../edit/saveEdit";

/** The island's buttons while a library track is open in the editor (IMP-40), also a phone file's. `compact` (a phone): in a
 *  review Cancel is its icon. In Review, Skip and Save move to the next picked track. */
export function EditButtons({ className = "", compact = false }: { className?: string; compact?: boolean }) {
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
      {review && <span className="shrink-0 text-xs text-muted" aria-live="polite" aria-label={`Reviewing ${review.at} of ${review.n}`}>{compact ? "" : "Reviewing "}{review.at} of {review.n}</span>}
      <Button type="button" variant="secondary" size="sm" aria-label="Cancel" className={review && compact ? "shrink-0" : className} disabled={editSaving} onClick={() => { endReview(); void closeEdit(); }}>
        <X aria-hidden />{review && compact ? null : " Cancel"}
      </Button>
      {review && (
        <Button type="button" variant="secondary" size="sm" className={className} disabled={editSaving} onClick={next}>
          <SkipForward aria-hidden /> Skip
        </Button>
      )}
      <Button type="button" size="sm" className={className} loading={editSaving} disabled={editLoading} data-save onClick={() => void saveEdit().then((ok) => ok && (review ? next() : void closeEdit()))}>
        <Check aria-hidden /> Save
      </Button>
    </>
  );
}
