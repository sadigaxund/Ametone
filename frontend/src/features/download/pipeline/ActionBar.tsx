import { useImportPrefs } from "@/stores/importPrefs";
import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { Check, Download, RefreshCw, SkipForward, X } from "lucide-react";
import { endReview, nextInReview, useReviewQueue } from "@/stores/reviewQueue";
import { paths } from "@/features/library/route";
import { ActionBar as LibActionBar, Button, Progress } from "my-you-eye";
import { AdvancedPopover } from "@/features/metadata/AdvancedPopover";
import { useRoute } from "@/app/router";
import { useEditTrack } from "@/stores/editTrack";
import { usePipeline } from "@/stores/pipelineStore";
import { leaveEdit, saveEdit } from "../edit/editMode";
import { resetToSearch } from "../source/actions";
import { ExportFields } from "./ExportFields";
import { SaveStatus } from "./SaveStatus";
import { startSave } from "./saveFlow";
import { endPhoneReview, nextPhoneFile, usePhoneReviewPlace } from "../phone/phoneReview";

/**
 * The Download view's bottom action bar (plan R5), at the end of the page, not floating (owner, 2026-12-06: pinned
 * above the player it covered the Metadata fields on phones and floated mid-page; my-you-eye ActionBar has no
 * in-flow mode (Upstream: sadigaxund/my-you-eye#172), so `relative!` overrides its sticky and `bottom-auto!` its offset (a relative box with `bottom` moves up by it: above the player it covered the cards, 2026-12-08; the library does not merge classes; relative, not static, so the progress line, placed against the bar, stays on its top edge); noted in .dev/port/my-you-eye-notes.md):
 * [file name | .ext dropdown || status | Advanced | New | Download], all one control height, progress line on the top edge
 * (cache half success, process half primary). From md up the bar is two columns lined up with the Effects and Metadata
 * cards above it. Phone: two rows (joined name control, then the rest).
 */
/** Each button starts at its label's width and grows (equal halves on phones); 8rem is a minimum, never a cap, and a
 *  row too narrow for them moves a whole button to the next line: a label never breaks ("Save Changes" did when
 *  the window was narrowed, 2026-12-07). */
const BTN = "flex-1 md:flex-auto lg:min-w-32 lg:flex-none";

export function ActionBar() {
  const { cache, process, pct, saving } = usePipeline();
  const editing = useEditTrack((s) => !!s.editing);
  // A file from this device is open (the Android or desktop app): its original can go after Download.
  const hasOrigin = useImportPrefs((s) => s.origin.some(Boolean)) && canDeleteOriginals();
  const editSaving = useEditTrack((s) => s.saving);
  const { go } = useRoute();
  // Edit mode (docs/plan.md 15.2): Cancel and Save take you back to where Edit was pressed.
  const back = () => { const to = useEditTrack.getState().editing?.back ?? "library"; leaveEdit(); go(to); };
  // Review One by One (mock I3): Skip and Save move to the next picked track; Cancel ends the review.
  const reviewAt = useReviewQueue((s) => s.at);
  const reviewN = useReviewQueue((s) => s.ids.length);
  const review = reviewN ? { at: reviewAt + 1, n: reviewN } : null;
  // Files picked in This Phone search, reviewed one by one: Skip opens the next, a finished save too (saveFlow).
  const phoneReview = usePhoneReviewPlace();
  const next = () => { leaveEdit(); const id = nextInReview(); go(id == null ? useReviewQueue.getState().back : paths.edit(id)); };
  const cachePct = Math.min(100, pct * 2);
  const processPct = Math.max(0, (pct - 50) * 2);
  return (
    <LibActionBar
      aria-label="Export"
      className="relative! bottom-auto!"
      progress={
        <Progress
          size="xs"
          label="Export progress"
          segments={[
            { value: cache === "done" ? 100 : cachePct, variant: "success" },
            { value: process === "done" ? 100 : processPct, variant: "default" },
          ]}
        />
      }
    >
      {/* Two invisible columns over the two cards: the bar's padding plus the name field span exactly the Effects card,
          the buttons the Metadata card (gap = the cards' 1rem gap + the bar's padding on both sides). */}
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:grid md:grid-cols-2 md:gap-x-[calc(1rem+2*var(--spacing-panel-sm))]">
        <div className="flex min-w-0 flex-1 basis-full items-center gap-2 md:gap-3">
          <ExportFields />
        </div>
        <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 md:justify-end md:gap-3">
          <SaveStatus />
          <AdvancedPopover side="top" />
          {!editing && hasOrigin && <DeleteAfterSwitch />}
          {editing ? (
            <>
              {review && <span className="shrink-0 text-sm text-muted" aria-live="polite">Reviewing {review.at} of {review.n}</span>}
              <Button type="button" variant="secondary" size="sm" className={BTN} disabled={editSaving} onClick={() => { endReview(); back(); }}>
                <X aria-hidden /> Cancel
              </Button>
              {review && (
                <Button type="button" variant="secondary" size="sm" className={BTN} disabled={editSaving} onClick={next}>
                  <SkipForward aria-hidden /> Skip
                </Button>
              )}
              <Button type="button" size="sm" className={BTN} loading={editSaving} onClick={() => void saveEdit().then((ok) => ok && (review ? next() : back()))}>
                <Check aria-hidden /> Save
              </Button>
            </>
          ) : (
            <>
              {phoneReview && <span className="shrink-0 text-sm text-muted" aria-live="polite">Reviewing {phoneReview.at} of {phoneReview.n}</span>}
              <Button type="button" variant="secondary" size="sm" className={BTN} onClick={() => { endPhoneReview(); resetToSearch(); }}>
                {phoneReview ? <><X aria-hidden /> Cancel</> : <><RefreshCw aria-hidden /> New</>}
              </Button>
              {phoneReview && (
                <Button type="button" variant="secondary" size="sm" className={BTN} disabled={saving} onClick={() => void nextPhoneFile()}>
                  <SkipForward aria-hidden /> Skip
                </Button>
              )}
              <Button type="button" size="sm" className={BTN} loading={saving} onClick={() => void startSave()}>
                <Download aria-hidden /> Download
              </Button>
            </>
          )}
        </div>
      </div>
    </LibActionBar>
  );
}
