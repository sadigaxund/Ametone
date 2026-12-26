// Several songs looked up on the server (feature "details"): this page follows the list and sends what is chosen.
import { create } from "zustand";
import { addPending, pendingDo, pendingStatus, type FillMode, type PendingSong, type PendingStatus, type SongSave } from "@/api";
import { hasFeature } from "@/api/compat";
import { useConfig } from "@/app/configStore";
import { queryClient } from "@/app/queryClient";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { libraryKey } from "@/features/library/data";
import { openManyDetails } from "../window";

interface Pending {
  rev: number;
  mode: FillMode;
  ids: number[];
  waiting: number;
  saving: number;
  songs: Record<number, PendingSong>;
}

const EMPTY: Pending = { rev: 0, mode: "fill", ids: [], waiting: 0, saving: 0, songs: {} };
export const usePending = create<Pending>(() => EMPTY);

let timer: number | undefined;
/** Songs handed over to the server in this page's last Save. */
let handed = 0;

function apply(st: PendingStatus) {
  const was = usePending.getState();
  const songs: Record<number, PendingSong> = {}, fresh = new Map(st.items.map((s) => [s.id, s]));
  for (const id of st.ids) {
    const s = fresh.get(id) ?? was.songs[id];
    if (s) songs[id] = s;
  }
  usePending.setState({ rev: st.rev, mode: st.mode, ids: st.ids, waiting: st.waiting, saving: st.saving, songs });
  // full-refetch: many songs changed on the server (it answers with what changed only).
  if (was.saving > st.saving) void queryClient.invalidateQueries({ queryKey: libraryKey });
  if (was.saving && !st.saving && handed) {
    const lost = st.ids.length;
    toastInfo(lost ? `Saved ${handed - lost} of ${handed} songs` : `Saved ${handed} song${handed === 1 ? "" : "s"}`);
    handed = 0;
  }
  window.clearTimeout(timer);
  if (st.waiting || st.saving) timer = window.setTimeout(followPending, 1500);
}

/** Look at the list now, and again while it works. A server that was restarted counts anew. */
export function followPending() {
  if (!hasFeature(useConfig.getState().config, "details")) return;
  const { rev } = usePending.getState();
  void pendingStatus(rev).then((st) => (st.rev < rev ? pendingStatus(0) : st)).then(apply, () => {
    window.clearTimeout(timer);
    if (usePending.getState().ids.length) timer = window.setTimeout(followPending, 4000);
  });
}

const act = async (name: string, what: Promise<PendingStatus>) => {
  try {
    apply(await what);
    return true;
  } catch (e) {
    // toast-passthrough: `name` is a fixed sentence given by the caller
    toastFail(name, "Search Details failed", e);
    return false;
  }
};

/** Library songs join the list, whose window opens. */
export async function searchMany(ids: number[]) {
  openManyDetails();
  await act("Could not search", addPending(ids).then((st) => {
    if (!st.added && !st.waiting) toastInfo("These songs are in the list already");
    return st;
  }));
}

const since = () => usePending.getState().rev;
export const stopPending = () => act("Could not stop", pendingDo("stop", { since: since() }));
export const discardPending = () => act("Could not discard", pendingDo("discard", { since: since() }));

/** Shown at once; the server keeps it. */
export function choosePending(body: { mode?: FillMode; ids?: number[]; on?: boolean; picks?: PendingSong["picks"]; found?: PendingSong["found"] }) {
  usePending.setState((s) => {
    const songs = { ...s.songs };
    for (const id of body.ids ?? []) {
      const it = songs[id];
      if (it) songs[id] = { ...it, ...(body.on === undefined ? {} : { on: body.on }), ...(body.picks ? { picks: body.picks } : {}), ...(body.found ? { found: body.found, state: it.state === "none" ? "check" : it.state } : {}) };
    }
    return { mode: body.mode ?? s.mode, songs };
  });
  return act("Could not keep this choice", pendingDo("choose", { ...body, since: since() }));
}

export async function savePending(items: SongSave[]) {
  handed = items.length;
  return act("Could not save", pendingDo("save", { items, since: since() }));
}
