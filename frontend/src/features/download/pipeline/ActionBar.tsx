import { useImportPrefs } from "@/stores/importPrefs";
import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { RefreshCw, SkipForward, X } from "lucide-react";
import { ActionBar as LibActionBar, Button, Progress } from "my-you-eye";
import { AdvancedPopover } from "@/features/metadata/AdvancedPopover";
import { useEditTrack } from "@/stores/editTrack";
import { usePipeline } from "@/stores/pipelineStore";
import { cancelUpload, resetToSearch } from "../source/actions";
import { useSource } from "@/stores/downloadSource";
import { ExportFields } from "./ExportFields";
import { SaveStatus } from "./SaveStatus";
import { ImportButton } from "./ImportButton";
import { EditButtons } from "./EditButtons";
import { startSave } from "./saveFlow";
import { cancelReview, skipReviewItem, useReviewPlace } from "../review";

/**
 * The Download view's bottom action bar (plan R5), at the end of the page, not floating (owner, 2026-12-06: pinned
 * above the player it covered the Metadata fields on phones and floated mid-page, so it is `position="static"`):
 * [file name | .ext dropdown || status | Advanced | New | Import], all one control height, progress line on the top edge
 * (cache half success, process half primary). From md up the bar is two columns lined up with the Effects and Metadata
 * cards above it. Phone: two rows (joined name control, then the rest).
 */
/** Each button starts at its label's width and grows (equal halves on phones); 8rem is a minimum, never a cap, and a
 *  row too narrow for them moves a whole button to the next line: a label never breaks ("Save Changes" did when
 *  the window was narrowed, 2026-12-07). */
const BTN = "flex-1 md:flex-auto lg:min-w-32 lg:flex-none";

export function ActionBar() {
  const { cache, process, pct, saving } = usePipeline();
  const uploading = useSource((s) => s.uploadPct !== null);
  const editing = useEditTrack((s) => !!s.editing);
  // A file from this device is open (the Android or desktop app): its original can go after Download.
  const hasOrigin = useImportPrefs((s) => s.origin.some(Boolean)) && canDeleteOriginals();
  // Files picked in This Phone search, reviewed one by one: Skip opens the next, a finished save too (saveFlow).
  const phoneReview = useReviewPlace();
  const cachePct = Math.min(100, pct * 2);
  const processPct = Math.max(0, (pct - 50) * 2);
  return (
    <LibActionBar
      aria-label="Export"
      position="static"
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
            <EditButtons className={BTN} />
          ) : (
            <>
              {phoneReview && <span className="shrink-0 text-sm text-muted" aria-live="polite">Reviewing {phoneReview.at} of {phoneReview.n}</span>}
              <Button type="button" variant="secondary" size="sm" className={BTN} onClick={() => { cancelUpload(); void cancelReview(); resetToSearch(); }}>
                {phoneReview || uploading ? <><X aria-hidden /> Cancel</> : <><RefreshCw aria-hidden /> New</>}
              </Button>
              {phoneReview && (
                <Button type="button" variant="secondary" size="sm" className={BTN} disabled={saving} onClick={() => void skipReviewItem()}>
                  <SkipForward aria-hidden /> Skip
                </Button>
              )}
              <ImportButton className={BTN} saving={saving} onClick={() => void startSave()} />
            </>
          )}
        </div>
      </div>
    </LibActionBar>
  );
}
