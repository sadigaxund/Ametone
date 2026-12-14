import { useEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { Button, EmptyState } from "my-you-eye";
import { useCanEdit } from "@/app/configStore";
import { closeTo, openedFrom, replaceWith, useRoute } from "@/app/router";
import { EditSkeleton } from "@/features/library/edit/EditSkeleton";
import { paths } from "@/features/library/route";
import { useEditTrack } from "@/stores/editTrack";
import { DownloadView } from "./DownloadView";
import { editChanged, enterEdit, leaveEdit } from "./edit/editMode";

/** Import's two pages: its own (`#/import`) and a library track in its editor (`#/library/edit/<id>`, IMP-40). */
export function ImportPage() {
  const { rest } = useRoute();
  const id = rest[0] === "edit" ? Number(rest[1]) : 0;
  return id ? <EditPage key={id} id={id} /> : <OwnPage />;
}

/** Import's own work. It is set aside while a track is open in the editor, so Back to here goes on to the editor when
 *  something was changed there, and else closes it. */
function OwnPage() {
  const editing = useEditTrack((s) => s.editing?.detail.id);
  const canEdit = useCanEdit();
  useEffect(() => {
    if (!editing) return;
    if (editChanged()) replaceWith(paths.edit(editing));
    else leaveEdit();
  }, [editing]);
  // A listener on a server without a library: there is nothing here for them (with one, App sends them to it).
  if (!canEdit) return <EmptyState title="This server has no music library to listen to." />;
  return editing ? null : <DownloadView />;
}

function EditPage({ id }: { id: number }) {
  const canEdit = useCanEdit(); // a listener is sent to the Library (App)
  const open = useEditTrack((s) => s.editing?.detail.id === id);
  const [failed, setFailed] = useState(false);
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current || !canEdit) return; // once per visit, however often this renders
    entered.current = true;
    void enterEdit(id).then((ok) => { if (!ok) setFailed(true); });
  }, [id, canEdit]);
  // Open and then not any more, with this page still here: the track was deleted on another device.
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !open) setFailed(true);
    was.current = open;
  }, [open]);
  if (failed) {
    return (
      <EmptyState icon={<CircleAlert aria-hidden />} title="Track not found" description="It may have been deleted."
        action={<Button variant="secondary" onClick={() => void closeTo(openedFrom() ?? "library")}>Back to the library</Button>} />
    );
  }
  return open ? <DownloadView /> : <EditSkeleton />;
}
