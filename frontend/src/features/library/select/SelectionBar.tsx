import { ArrowDownToLine, CheckCheck, FileText, Heart, ListChecks, ListEnd, ListMinus, ListPlus, ListStart, Trash2 } from "lucide-react";
import type { LibraryItem } from "@/api";
import { useCanEdit } from "@/app/configStore";
import { useKeepAvailable } from "@/features/offline/keep";
import { useSelection } from "@/stores/selection";
import { openAddTo } from "../AddToSheet";
import {
  selAddAsTheyAre, selAddToPlaylist, selEnqueue, selFavorite, selFillFromNames, selKeepOffline, selNewPlaylist, selPlayNext, selRemoveFromPlaylist, selReview, selTrash,
} from "./selectActions";
import { selRemoveFromShare } from "./otherActions";
import { ActionsBar } from "./ActionsBar";
import { TrashSelectionBar } from "./OtherBars";
import { ImportSelectionBar } from "./PhoneBar";

/** The top bar while rows are selected: bar B for every list (ActionsBar.tsx); each kind brings its own actions. */
export function SelectionBar() {
  const kind = useSelection((s) => s.ctx?.kind);
  return kind === "trash" ? <TrashSelectionBar /> : kind === "phone" || kind === "results" ? <ImportSelectionBar /> : <TracksBar />;
}

function TracksBar() {
  const items = useSelection((s) => s.items) as LibraryItem[];
  const ctx = useSelection((s) => s.ctx);
  const canEdit = useCanEdit();
  const canKeep = useKeepAvailable();
  const playlists = ctx?.manualPlaylists ?? [];
  const allFav = items.length > 0 && items.every((t) => t.favorite);
  const addTo = () => openAddTo({
    title: `Add ${items.length} Track${items.length === 1 ? "" : "s"} To`,
    playlists: playlists.map((p) => ({ key: p.id, label: p.name, onSelect: () => void selAddToPlaylist(p.id) })),
    shared: [],
    onCreate: (name) => selNewPlaylist(name),
  });
  if (ctx?.kind === "unresolved") {
    // Unresolved (mock I4): its own actions, the import choices first.
    return (
      <ActionsBar what="tracks" actions={[
        { label: "Add as They Are", icon: <CheckCheck aria-hidden />, onSelect: () => void selAddAsTheyAre() },
        { label: "Review One by One", icon: <ListChecks aria-hidden />, onSelect: selReview },
        { label: "Fill In From File Names", icon: <FileText aria-hidden />, onSelect: () => void selFillFromNames() },
        "-",
        canEdit && { label: "Move to Trash", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void selTrash() },
      ]} />
    );
  }
  return (
    <ActionsBar what="tracks" actions={[
      { label: "Add To", icon: <ListPlus aria-hidden />, onSelect: addTo },
      { label: "Play Next", icon: <ListStart aria-hidden />, onSelect: selPlayNext },
      { label: "Add to Queue", icon: <ListEnd aria-hidden />, onSelect: selEnqueue },
      { label: allFav ? "Unfavorite" : "Favorite", icon: <Heart aria-hidden className={allFav ? "fill-current" : undefined} />, onSelect: () => void selFavorite() },
      canKeep && { label: "Keep Offline", icon: <ArrowDownToLine aria-hidden />, onSelect: selKeepOffline },
      ctx?.shareFollows ? false : "-",
      ctx?.shareFollows ? false : ctx?.shareToken ? { label: "Remove", icon: <ListMinus aria-hidden />, destructive: true, onSelect: () => void selRemoveFromShare(ctx.shareToken!) }
        : ctx?.inPlaylistId ? { label: "Remove", icon: <ListMinus aria-hidden />, destructive: true, onSelect: () => void selRemoveFromPlaylist(ctx.inPlaylistId!) }
          : canEdit && { label: "Move to Trash", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void selTrash() },
    ]} />
  );
}
