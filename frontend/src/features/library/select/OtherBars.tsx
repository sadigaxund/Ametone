import { RotateCcw, X } from "lucide-react";
import { useCanEdit, useIsAdmin } from "@/app/configStore";
import { useSelection } from "@/stores/selection";
import { selDeleteForever, selRestore, type TrashRow } from "./otherActions";
import { ActionsBar } from "./ActionsBar";

/** The top bar while Trash entries are selected: Restore and Delete for Good, for those this account may touch. */
export function TrashSelectionBar() {
  const items = useSelection((s) => s.items) as TrashRow[];
  const canEdit = useCanEdit();
  const admin = useIsAdmin();
  // A Music Folder file is this phone's own: its owner restores and deletes it whatever the server role.
  const phoneOnly = items.every((t) => t.where === "phone");
  return (
    <ActionsBar what="tracks" actions={[
      (canEdit || phoneOnly) && { label: "Restore", big: true, icon: <RotateCcw aria-hidden />, onSelect: () => void selRestore() },
      "-",
      (admin || phoneOnly) && { label: "Delete for Good", icon: <X aria-hidden />, destructive: true, onSelect: () => void selDeleteForever() },
    ]} />
  );
}
