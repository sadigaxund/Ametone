import type { ReactNode } from "react";
import { ArrowDownToLine, CheckCheck, CloudUpload, FileDown, FolderDown, ListChecks, ListMinus, Pencil, Search, Share2, Trash2, TriangleAlert } from "lucide-react";
import { canSaveToFolder, notInFolder, saveToFolder } from "./saveToFolder";
import { usePickers } from "@/api/local/pickers";
import { openShare } from "@/features/share/ShareDialog";
import { useShareAvailable } from "@/features/share/available";
import { trackTitle, createPlaylist, editShare, type LibraryItem, type PlaylistSummary } from "@/api";
import { onServer, serverCopy, uploadPhone } from "./uploadPhone";
import { useRoute } from "@/app/router";
import { useCanEdit, useFeature } from "@/app/configStore";
import { openTrackDetails } from "@/features/details/window";
import { toggleKeep, useIsKept, useKeepAvailable, useKeptWith } from "@/features/offline/keep";
import { moveToUnresolved, resolve, review, useCanSetAside } from "./unresolvedActions";
import { lookAgain, removeMissing } from "./missingActions";
import { paths } from "./route";
import { useShareLinks, useLinkAction } from "@/features/share/links";
import { addItemToPlaylist, deleteItem, downloadItem, rememberNewPlaylist, removeItemFromPlaylist } from "./trackActions";
import type { AddToEntry } from "./AddToSheet";
import { trackKey } from "@/util/trackKey";

/** One entry of a track's menu (the dropdown and the phone's sheet draw the same list). */
export interface MenuAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
  /** Its words on a phone's sheet, where they must be shorter. */
  short?: string;
  /** On a phone's sheet, small under its words: one line each, so a long name never stretches the box. */
  under?: string;
  /** Among the sheet's big buttons. */
  big?: boolean;
  /** Its place on the sheet: the lower, the rarer and the higher up. */
  rank?: number;
  /** On a computer it is under More, when there are several. */
  more?: boolean;
}

export interface AddToModel {
  /** "Upload and Add To" or "Add To". */
  label: string;
  title: string;
  sub?: string;
  playlists: AddToEntry[];
  shared: AddToEntry[];
  onCreate: (name: string) => Promise<unknown>;
  /** The track's id on the server, to ask which playlists hold it; none for a phone track not uploaded. */
  holdKey?: string;
}

const short = (name: string) => (name.length > 22 ? `${name.slice(0, 21).trimEnd()}…` : name);

/** What a track's menu offers, in one place: the dropdown (computers) and the sheet (phones, LIB-52) both read it. */
export function useTrackMenu(item: LibraryItem, manualPlaylists: PlaylistSummary[], inPlaylistId: string | null) {
  const { go } = useRoute();
  const canEdit = useCanEdit();
  const name = trackTitle(item);
  const canSearch = useFeature("details") && canEdit;
  const canSetAside = useCanSetAside() && canEdit;
  const canKeep = useKeepAvailable();
  const kept = useIsKept("track", trackKey(item));
  const keptWith = useKeptWith(item.id);
  const canShare = useShareAvailable();
  const shared = useShareLinks();
  const run = useLinkAction();
  const key = trackKey(item);
  // A phone track beside the server's library: everything works; what needs the server
  // (playlists, Shared lists, sharing) uploads it first, in the same tap.
  const phoneRow = item.id < 0;
  const inFolder = !phoneRow && notInFolder([item]).length === 0;
  const uploaded = phoneRow && onServer(key);
  const viaServer = (fn: (it: LibraryItem) => unknown) => () =>
    void (phoneRow ? serverCopy(key, -item.id) : Promise.resolve(item)).then((it) => it && fn(it));
  const up = phoneRow && !uploaded ? "Upload and " : "";
  // A listener cannot put a phone track on the server, so it offers no list or share that needs one.
  const viaUpload = !phoneRow || uploaded || canEdit;
  const addTo: AddToModel | null = viaUpload && !item.unresolved ? {
    label: `${up}Add To`,
    title: `Add \u201c${name}\u201d To`,
    sub: up ? "Uploads it first" : undefined,
    holdKey: phoneRow && !uploaded ? undefined : key,
    playlists: manualPlaylists.map((p) => ({ key: p.id, label: p.name, onSelect: viaServer((it) => addItemToPlaylist(p.id, it)) })),
    shared: shared.filter((s) => !s.follow).map((s) => ({ key: s.token, label: s.title, note: s.track_ids.includes(key) ? "Already in it" : undefined, onSelect: viaServer((it) => run(() => editShare(s.token, { add: [trackKey(it)] }))) })),
    onCreate: async (pl) => {
      const it = phoneRow ? await serverCopy(key, -item.id) : item;
      if (!it) return;
      const p = await createPlaylist({ name: pl, kind: "manual" });
      rememberNewPlaylist(p);
      await addItemToPlaylist(p.id, it);
    },
  } : null;
  // Its file is not found: only what helps with that (LIB-62), for those who may change the library.
  if (item.missing) {
    const look: MenuAction = { label: "Look Again", icon: <Search aria-hidden />, onSelect: () => void lookAgain(item) };
    return {
      name, addTo: null, missing: true, keep: null,
      rest: canEdit || item.id < 0 ? [look] : [],
      danger: canEdit || item.id < 0 ? { label: "Remove", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void removeMissing(item) } : null,
    };
  }
  const noFolder = usePickers.getState().noFolder;
  const rest: MenuAction[] = [];
  if (canShare && viaUpload && !item.unresolved) rest.push({ label: `${up}Share`, icon: <Share2 aria-hidden />, rank: 60, onSelect: viaServer((it) => openShare({ kind: "track", ref: trackKey(it), title: trackTitle(it) })) });
  if (item.unresolved && canEdit) rest.unshift(
    { label: "Resolve", big: true, icon: <CheckCheck aria-hidden />, onSelect: () => void resolve([item]) },
    { label: "Review", big: true, icon: <ListChecks aria-hidden />, onSelect: () => review([item]) },
  );
  else if (canEdit || phoneRow) rest.push({ label: "Edit", icon: <Pencil aria-hidden />, rank: 70, onSelect: () => go(paths.edit(item.id)) });
  if (canSearch && !phoneRow && !item.unresolved) rest.push({ label: "Search Details", rank: 50, icon: <Search aria-hidden />, onSelect: () => openTrackDetails(item) });
  if (phoneRow && canEdit) rest.push({ label: uploaded ? "On the Server" : "Upload to Server", icon: <CloudUpload aria-hidden />, disabled: uploaded, onSelect: () => void uploadPhone([-item.id]) });
  const keep: MenuAction | null = canKeep && !phoneRow && !item.unresolved ? {
    label: kept ? "Don't Keep" : keptWith ? `Kept with ${short(keptWith)}` : "Keep Offline", disabled: !kept && !!keptWith,
    ...(!kept && keptWith ? { short: "Kept with", under: keptWith } : {}),
    rank: 40, more: true, icon: <ArrowDownToLine aria-hidden />, onSelect: () => void toggleKeep({ kind: "track", key, name }),
  } : null;
  if (keep) rest.push(keep);
  if (!phoneRow) rest.push({ label: "Save File", rank: 30, more: true, icon: <FileDown aria-hidden />, onSelect: () => downloadItem(item) });
  if (!phoneRow && canSaveToFolder()) rest.push({ label: inFolder ? "In Music Folder" : "Save to Music Folder", short: inFolder ? undefined : "To Music Folder", rank: 20, more: true, icon: <FolderDown aria-hidden />, disabled: inFolder || noFolder, onSelect: () => void saveToFolder([item], `"${name}"`) });
  if (canSetAside && !phoneRow && !item.unresolved) rest.push({ label: "Move to Unresolved", short: "To Unresolved", rank: 10, more: true, icon: <TriangleAlert aria-hidden />, onSelect: () => void moveToUnresolved([item]) });
  let danger: MenuAction | null = null;
  if (phoneRow) danger = { label: "Delete from Phone", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void deleteItem(item) };
  else if (inPlaylistId) danger = { label: "Remove", icon: <ListMinus aria-hidden />, destructive: true, onSelect: () => void removeItemFromPlaylist(inPlaylistId, item) };
  else if (canEdit) danger = { label: "Delete", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void deleteItem(item) };
  return { name, addTo, rest, danger, keep, missing: false };
}
