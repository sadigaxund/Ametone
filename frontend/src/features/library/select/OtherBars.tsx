import { useEffect } from "react";
import { CheckCheck, ListChecks, ListStart, RotateCcw, SquareCheckBig, X } from "lucide-react";
import { Button, Tooltip } from "my-you-eye";
import { useCanEdit, useIsAdmin } from "@/app/configStore";
import { clearSelection, selectAll, useSelection } from "@/stores/selection";
import { selDeleteForever, selPhoneAsTheyAre, selPhoneReview, selQueueRemove, selQueueToTop, selRestore, type TrashRow } from "./otherActions";

/** Esc ends the selection, as × does. */
export function useEscClears() {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") clearSelection(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
}

function Icon({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip content={label}>
      <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick}>{children}</Button>
    </Tooltip>
  );
}

/** The count, and Select All while some are left out. */
function Count() {
  const k = useSelection((s) => s.items.length);
  const all = useSelection((s) => (s.ctx?.list.length ?? 0) <= s.items.length);
  return (
    <>
      <Icon label="Clear Selection" onClick={clearSelection}><X aria-hidden /></Icon>
      <span className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">{k} Selected</span>
      {!all && <Icon label="Select All" onClick={selectAll}><SquareCheckBig aria-hidden /></Icon>}
    </>
  );
}

/** The top bar while Trash entries are selected: Restore and Delete for Good, for those this account may touch. */
export function TrashSelectionBar() {
  const items = useSelection((s) => s.items) as TrashRow[];
  const canEdit = useCanEdit();
  const admin = useIsAdmin();
  // A Music Folder file is this phone's own: its owner restores and deletes it whatever the server role.
  const phoneOnly = items.every((t) => t.where === "phone");
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" role="toolbar" aria-label="Selected tracks">
      <Count />
      {(canEdit || phoneOnly) && <Icon label="Restore" onClick={() => void selRestore()}><RotateCcw aria-hidden /></Icon>}
      {(admin || phoneOnly) && <Icon label="Delete for Good" onClick={() => void selDeleteForever()}><X aria-hidden className="text-danger" /></Icon>}
    </div>
  );
}

/** Up Next's heading while its entries are selected (the player has no top bar): Play Next and Remove. */
export function QueueSelectionBar() {
  useEscClears();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1" role="toolbar" aria-label="Selected tracks in Up Next">
      <Count />
      <Icon label="Play Next" onClick={selQueueToTop}><ListStart aria-hidden /></Icon>
      <Icon label="Remove from Up Next" onClick={selQueueRemove}><X aria-hidden className="text-danger" /></Icon>
    </div>
  );
}

/** The top bar while files found on this phone are selected (Import): Add as They Are or Review One by One. */
export function PhoneSelectionBar() {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" role="toolbar" aria-label="Selected files">
      <Count />
      <Icon label="Add as They Are" onClick={() => void selPhoneAsTheyAre()}><CheckCheck aria-hidden /></Icon>
      <Icon label="Review One by One" onClick={selPhoneReview}><ListChecks aria-hidden /></Icon>
    </div>
  );
}
