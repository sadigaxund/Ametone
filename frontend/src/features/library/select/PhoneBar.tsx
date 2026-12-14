import { CheckCheck, Clock, ListChecks } from "lucide-react";
import { clearSelection, useSelection } from "@/stores/selection";
import { ActionsBar } from "./ActionsBar";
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

/**
 * The top bar while files found on this phone or plugin results are selected (Import): the three choices every import
 * of several offers (docs/plan.md 30, 34), in the Actions menu: Add as They Are, Review One by One, Review Later.
 */
export function ImportSelectionBar() {
  const results = useSelection((s) => s.ctx?.kind === "results");
  return (
    <ActionsBar what={results ? "results" : "files"} actions={[
      { label: "Add as They Are", icon: <CheckCheck aria-hidden />, onSelect: () => void importPicked(false) },
      { label: "Review One by One", icon: <ListChecks aria-hidden />, onSelect: reviewPicked },
      (!results || canSaveLater()) && { label: "Review Later", icon: <Clock aria-hidden />, onSelect: () => void importPicked(true) },
    ]} />
  );
}
