import { ArrowDownToLine, CheckCheck, Heart, ListChecks, ListEnd, ListMinus, ListPlus, ListStart, Search, Trash2, TriangleAlert } from "lucide-react";
import type { LibraryItem } from "@/api";
import { useCanEdit, useFeature } from "@/app/configStore";
import { useKeepAvailable } from "@/features/offline/keep";
import { searchMany } from "@/features/details/many/pending";
import { clearSelection, useSelection } from "@/stores/selection";
import { openAddTo } from "../AddToSheet";
import { editShare } from "@/api";
import { useLinkAction, useShareLinks } from "@/features/share/links";
import {
  selAddToPlaylist, selEnqueue, selFavorite, selKeepOffline, selNewPlaylist, selPlayNext, selRemoveFromPlaylist, selTrash,
} from "./selectActions";
import { selResolve, selReview, selSetAside, useCanSetAside } from "../unresolvedActions";
import { selRemoveFromShare } from "./otherActions";
import { ActionsBar } from "./ActionsBar";
import { TrashSelectionBar } from "./OtherBars";
import { ImportSelectionBar } from "./PhoneBar";
import { trackKey } from "@/util/trackKey";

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
  const canSetAside = useCanSetAside() && canEdit && items.every((t) => t.id > 0 && !t.unresolved);
  const canSearch = useFeature("details") && canEdit;
  const onServer = items.filter((t) => t.id > 0 && !t.missing).map((t) => t.id);
  const aside = items.some((t) => t.unresolved); // no Favorite, Add To or Keep Offline for these
  const playlists = ctx?.manualPlaylists ?? [];
  const allFav = items.length > 0 && items.every((t) => t.favorite);
  const shares = useShareLinks();
  const run = useLinkAction();
  const keys = items.filter((t) => t.id > 0).map(trackKey); // tracks on the server (a phone's own are not)
  const addTo = () => openAddTo({
    title: `Add ${items.length} Track${items.length === 1 ? "" : "s"} To`,
    playlists: playlists.map((p) => ({ key: p.id, label: p.name, onSelect: () => void selAddToPlaylist(p.id) })),
    shared: keys.length ? shares.filter((s) => !s.follow).map((s) => ({
      key: s.token, label: s.title, onSelect: () => void run(() => editShare(s.token, { add: keys.filter((k) => !s.track_ids.includes(k)) })),
    })) : [],
    onCreate: (name) => selNewPlaylist(name),
  });
  if (ctx?.kind === "unresolved") {
    return (
      <ActionsBar what="tracks" actions={[
        { label: "Resolve", big: true, icon: <CheckCheck aria-hidden />, onSelect: () => void selResolve() },
        { label: "Review", big: true, icon: <ListChecks aria-hidden />, onSelect: selReview },
        "-",
        canEdit && { label: "Move to Trash", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void selTrash() },
      ]} />
    );
  }
  return (
    <ActionsBar what="tracks" actions={[
      { label: "Add To", short: "Add", big: true, rank: 90, disabled: aside, icon: <ListPlus aria-hidden />, onSelect: addTo },
      { label: "Play Next", short: "Next", big: true, icon: <ListStart aria-hidden />, onSelect: selPlayNext },
      { label: "Add to Queue", short: "Queue", big: true, icon: <ListEnd aria-hidden />, onSelect: selEnqueue },
      { label: allFav ? "Unfavorite" : "Favorite", big: true, disabled: aside, icon: <Heart aria-hidden className={allFav ? "fill-current" : undefined} />, onSelect: () => void selFavorite() },
      canSearch && { label: "Search Details", rank: 50, disabled: aside || !onServer.length, icon: <Search aria-hidden />, onSelect: () => { void searchMany(onServer); clearSelection(); } },
      canKeep && { label: "Keep Offline", rank: 40, disabled: aside, icon: <ArrowDownToLine aria-hidden />, onSelect: selKeepOffline },
      canSetAside && !ctx?.shareToken && { label: "Move to Unresolved", short: "To Unresolved", rank: 10, icon: <TriangleAlert aria-hidden />, onSelect: () => void selSetAside() },
      ctx?.shareFollows ? false : "-",
      ctx?.shareFollows ? false : ctx?.shareToken ? { label: "Remove", icon: <ListMinus aria-hidden />, destructive: true, onSelect: () => void selRemoveFromShare(ctx.shareToken!) }
        : ctx?.inPlaylistId ? { label: "Remove", icon: <ListMinus aria-hidden />, destructive: true, onSelect: () => void selRemoveFromPlaylist(ctx.inPlaylistId!) }
          : canEdit && { label: "Move to Trash", icon: <Trash2 aria-hidden />, destructive: true, onSelect: () => void selTrash() },
    ]} />
  );
}
