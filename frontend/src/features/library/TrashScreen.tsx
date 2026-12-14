import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Trash2, X } from "lucide-react";
import { emptyTrash, listTrash, type TrashItem } from "@/api";
import { confirm } from "@/app/confirm";
import { useCanEdit, useIsAdmin } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { EmptyState, MediaRow } from "my-you-eye";
import type { SelectionContext } from "@/stores/selection";
import { RowContextMenu, RowMore } from "./select/RowContextMenu";
import { SelectTick } from "./select/RowParts";
import type { TrashRow } from "./select/otherActions";
import { useRowSelect } from "./select/useRowSelect";
import { BarButton, ListHeader } from "./ListHeader";
import { useCrumbs } from "./crumbs";
import { fmtSize } from "./listMeta";
import { forgetNow, restoreNow } from "./trashNow";

const daysLeft = (n: number) => (n <= 0 ? "Goes today" : n === 1 ? "1 day left" : `${n} days left`);

/**
 * `#/library/trash`: deleted tracks, kept 30 days (docs/plan.md 24, LIB-46). Not playable. Editors and admins
 * restore; only an admin deletes for good or empties it.
 */
export function TrashScreen() {
  const qc = useQueryClient();
  const { library } = useCrumbs();
  const canEdit = useCanEdit();
  const admin = useIsAdmin();
  const q = useQuery({ queryKey: ["trash"], queryFn: () => listTrash(canEdit), refetchOnMount: "always" });
  // Rows for selecting several (mock S1): a Trash entry's id is its track id.
  const items: TrashRow[] = useMemo(() => (q.data?.items ?? []).map((t) => ({ ...t, id: t.track_id })), [q.data]);
  const days = q.data?.days ?? 30;
  // Beside a server the list holds both kinds: each says where it lives (owner, 2026-12-08).
  const mixed = items.some((t) => t.where === "phone") && items.some((t) => t.where !== "phone");

  // Emptying the Trash changes only the Trash: the library and playlists are not loaded again.
  const refresh = () => qc.invalidateQueries({ queryKey: ["trash"] });
  const run = async (work: () => Promise<unknown>, done?: string) => {
    try {
      await work();
      await refresh();
      // toast-passthrough: `done` is a fixed sentence given by the caller
      if (done) toastInfo(done);
    } catch (e) {
      toastFail("That did not work", "Trash action failed", e);
    }
  };
  // At once (VIS-25): the row leaves the Trash now; a refusal puts it back with an error.
  const restore = (t: TrashItem) => void restoreNow([t]).then((no) => no.length ? toastError("Could not restore the track") : toastInfo("Restored to the library"));
  const forever = async (t: TrashItem) => {
    const ok = await confirm({ title: `Delete "${t.title}" for good?`, description: "The track and its files are deleted for good.", confirmLabel: "Delete for Good", destructive: true });
    if (ok) void forgetNow([t]).then((no) => { if (no.length) toastError("Could not delete the track for good"); });
  };
  const empty = async () => {
    const ok = await confirm({ title: "Empty the Trash?", description: "These tracks and their files are deleted for good.", confirmLabel: "Empty Trash", destructive: true });
    if (ok) void run(() => emptyTrash());
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ListHeader
        crumbs={[library]} kind="Built-in" info={`Deleted tracks wait here ${days} days, then go for good. Restore puts one back where it was.`} title="Trash"
        stats={trashStats(items)} cover={null} fallbackIcon={<Trash2 aria-hidden />} tracks={[]} noShuffle noPlay
        extra={admin && (
          <BarButton label="Empty Trash" onClick={items.length ? () => void empty() : undefined}>
            <Trash2 aria-hidden className={items.length ? undefined : "opacity-40"} />
          </BarButton>
        )}
      />
      {q.status === "pending" ? null : items.length === 0 ? (
        <EmptyState icon={<Trash2 aria-hidden />} title="Nothing in the Trash." />
      ) : (
        <div role="list" className="flex min-w-0 flex-col gap-0.5">
          {items.map((t, i) => (
            <TrashEntry key={t.id} t={t} index={i} list={items} mixed={mixed} canEdit={canEdit} admin={admin} onRestore={() => restore(t)} onForever={() => void forever(t)} />
          ))}
        </div>
      )}
    </div>
  );
}

interface EntryProps {
  t: TrashRow; index: number; list: TrashRow[]; mixed: boolean; canEdit: boolean; admin: boolean;
  onRestore: () => void; onForever: () => void;
}

/** One deleted track. Not playable: a tap only picks it while selecting. */
function TrashEntry({ t, index, list, mixed, canEdit, admin, onRestore, onForever }: EntryProps) {
  const ctx: SelectionContext = { kind: "trash", list, inPlaylistId: null, manualPlaylists: [] };
  const { selecting, selected, pick, rowProps } = useRowSelect(t, index, ctx);
  // A Music Folder file is this phone's own: its owner restores and deletes it whatever the server role.
  const mayRestore = canEdit || t.where === "phone";
  const mayDelete = admin || t.where === "phone";
  // One ⋮ holds everything (owner 2026-12-10, mock R1).
  const actions = [
    mayRestore && { label: "Restore", icon: <RotateCcw aria-hidden />, onSelect: onRestore },
    mayDelete && { label: "Delete for Good", icon: <X aria-hidden />, onSelect: onForever, destructive: true },
  ];
  return (
    <RowContextMenu onPick={pick} selecting={selecting} actions={actions}>
    <div className="group/row relative flex min-w-0 select-none [-webkit-touch-callout:none]" {...rowProps}>
      <MediaRow
        className="min-w-0 flex-1"
        title={t.title}
        subtitle={[t.artists.join(", "), t.album, mixed && (t.where === "phone" ? "Music Folder" : "Server")].filter(Boolean).join(" · ")}
        meta={daysLeft(t.days_left)}
        active={selecting && selected}
        onSelect={selecting ? pick : undefined}
        actions={selecting ? <SelectTick selected={selected} onToggle={pick} name={t.title} /> : <RowMore name={t.title} onPick={pick} actions={actions} />}
      />
    </div>
    </RowContextMenu>
  );
}

/** Tracks, the space they take, and when the oldest goes for good (owner 2026-12-10). */
function trashStats(items: TrashRow[]) {
  const bytes = items.reduce((a, t) => a + (t.size || 0), 0);
  const next = items.length ? Math.min(...items.map((t) => t.days_left)) : null;
  return [
    { label: "Tracks", value: String(items.length) },
    { label: "Size", value: bytes ? fmtSize(bytes) : "" },
    { label: "Next Gone In", value: next === null ? "" : next === 0 ? "Today" : next === 1 ? "1 day" : `${next} days` },
  ];
}
