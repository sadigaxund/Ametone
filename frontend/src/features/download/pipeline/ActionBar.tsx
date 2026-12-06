import { useImportPrefs } from "@/stores/importPrefs";
import { canDeleteOriginals } from "../phone/deleteOriginals";
import { DeleteAfterSwitch } from "../phone/DeleteAfterSwitch";
import { Check, Download, RefreshCw, X } from "lucide-react";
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

/**
 * The Download view's bottom action bar (plan R5), at the end of the page, not floating (owner, 2026-12-06: pinned
 * above the player it covered the Metadata fields on phones and floated mid-page; my-you-eye ActionBar has no
 * in-flow mode, so `relative!` overrides its sticky (the library does not merge classes; relative, not static, so the progress line, placed against the bar, stays on its top edge); noted in .dev/port/my-you-eye-notes.md):
 * [file name | .ext dropdown || status | Advanced | New | Download], all one control height, progress line on the top edge
 * (cache half success, process half primary). From md up the bar is two columns lined up with the Effects and Metadata
 * cards above it. Phone: two rows (joined name control, then the rest).
 */
export function ActionBar() {
  const { cache, process, pct, saving } = usePipeline();
  const editing = useEditTrack((s) => !!s.editing);
  // A file from this device is open (the Android or desktop app): its original can go after Download.
  const hasOrigin = useImportPrefs((s) => s.origin.some(Boolean)) && canDeleteOriginals();
  const editSaving = useEditTrack((s) => s.saving);
  const { go } = useRoute();
  // Edit mode (docs/plan.md 15.2): Cancel and Save Changes take you back to where Edit was pressed.
  const back = () => { const to = useEditTrack.getState().editing?.back ?? "library"; leaveEdit(); go(to); };
  const cachePct = Math.min(100, pct * 2);
  const processPct = Math.max(0, (pct - 50) * 2);
  return (
    <LibActionBar
      aria-label="Export"
      className="relative!"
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
        <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 md:flex-nowrap md:justify-end md:gap-3">
          <SaveStatus />
          <AdvancedPopover side="top" />
          {!editing && hasOrigin && <DeleteAfterSwitch />}
          {editing ? (
            <>
              <Button type="button" variant="secondary" size="sm" className="flex-1 lg:w-32 lg:flex-none" disabled={editSaving} onClick={back}>
                <X aria-hidden /> Cancel
              </Button>
              <Button type="button" size="sm" className="flex-1 lg:w-36 lg:flex-none" loading={editSaving} onClick={() => void saveEdit().then((ok) => ok && back())}>
                <Check aria-hidden /> Save Changes
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" size="sm" className="flex-1 lg:w-32 lg:flex-none" onClick={resetToSearch}>
                <RefreshCw aria-hidden /> New
              </Button>
              <Button type="button" size="sm" className="flex-1 lg:w-32 lg:flex-none" loading={saving} onClick={() => void startSave()}>
                <Download aria-hidden /> Download
              </Button>
            </>
          )}
        </div>
      </div>
    </LibActionBar>
  );
}
