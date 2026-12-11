import { CheckCheck, Clock, ListChecks, SquareCheckBig, X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { clearSelection, selectAll, useSelection } from "@/stores/selection";
import type { PhoneAudio } from "@/api/local/native";
import { importPhoneFiles } from "@/features/download/phone/phoneImport";
import { startReview } from "@/features/download/review";
import { canSaveLater, importLinks, type LinkRow } from "@/features/download/source/importLinks";

/** A file found by This Phone search as a row: its uri is its id. */
export type PhoneRow = PhoneAudio & { id: string };

/** Run an import of the picked files or plugin results, then let the list know (it greys out what is in the library). */
async function importPicked(later: boolean) {
  const { ctx, items } = useSelection.getState();
  clearSelection();
  if (ctx?.kind === "results") await importLinks(items as LinkRow[], later);
  else await importPhoneFiles(items as PhoneRow[], later);
  ctx?.after?.();
}

function reviewPicked() {
  const { items, ctx } = useSelection.getState();
  clearSelection();
  void startReview(ctx?.kind === "results" ? (items as LinkRow[]).map((link) => ({ link })) : (items as PhoneRow[]).map((file) => ({ file })));
}

function Icon({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip content={label}>
      <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>{children}</Button>
    </Tooltip>
  );
}

/**
 * The top bar while files found on this phone or plugin results are selected (Import): the three choices every import
 * of several offers (docs/plan.md 30, 34): Add as They Are, Review One by One, Review Later.
 */
export function ImportSelectionBar() {
  const k = useSelection((s) => s.items.length);
  const all = useSelection((s) => (s.ctx?.list.length ?? 0) <= s.items.length);
  const results = useSelection((s) => s.ctx?.kind === "results");
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" role="toolbar" aria-label={results ? "Selected results" : "Selected files"}>
      <Icon label="Clear Selection" onClick={clearSelection}><X aria-hidden /></Icon>
      <span className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">{k} Selected</span>
      {!all && <Icon label="Select All" onClick={selectAll}><SquareCheckBig aria-hidden /></Icon>}
      <Icon label="Add as They Are" onClick={() => void importPicked(false)}><CheckCheck aria-hidden /></Icon>
      <Icon label="Review One by One" onClick={reviewPicked}><ListChecks aria-hidden /></Icon>
      {(!results || canSaveLater()) && <Icon label="Review Later" onClick={() => void importPicked(true)}><Clock aria-hidden /></Icon>}
    </div>
  );
}
