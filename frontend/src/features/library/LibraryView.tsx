import { useServerSaveMode } from "@/app/configStore";
import { setStartView, useStartView } from "./startView";
import { SharedLinkView } from "@/features/share/SharedLinkView";
import { LinkView } from "@/features/guest/LinkView";
import { SharedDialogs } from "@/features/share/SharedDialogs";
import { GroupDialog } from "./browse/GroupDialog";
import { PlaylistAddTracks } from "./playlistMenu";
import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Button, EmptyState } from "my-you-eye";
import { CircleAlert, ListX } from "lucide-react";
import { fixedScope, PageScope, replaceWith, useRoute } from "@/app/router";
import { APP_BUILD } from "@/app/appBuild";
import { useCanEdit } from "@/app/configStore";
import { useLibraryUi } from "@/stores/libraryUi";
import { useIsMobile } from "@/util/useMediaQuery";
import { useLibrary, usePlaylists } from "./data";
import { BatchDialog } from "./BatchDialog";
import { LibraryToolbar } from "./LibraryToolbar";
import { paths, parseScreen, type ListSource } from "./route";
import { BrowseBand, BrowseScreen } from "./browse/BrowseScreen";
import { UnresolvedScreen } from "./UnresolvedScreen";
import { TrashScreen } from "./TrashScreen";
import { SourceHeader } from "./SourceHeader";
import { SourcesSidebar } from "./SourcesSidebar";
import { TrackList, TrackListSkeleton } from "./TrackList";
import { useVisible } from "./useVisible";
import { usePhoneFolders, usePhoneItems } from "./phoneFolders";
import { isPhoneLibrary } from "@/api/server";

/** In the toolbar's place while a playlist is reordered. */
function ReorderBar({ onDone }: { onDone: () => void }) {
  return (
    <div className="flex min-h-9 min-w-0 items-center justify-between gap-3">
      <span className="min-w-0 text-sm text-muted">Drag tracks into the order you like.</span>
      <Button variant="secondary" size="sm" onClick={onDone}>Done</Button>
    </div>
  );
}

interface ListProps {
  source: ListSource;
  data: ReturnType<typeof useLibrary>;
  manual: ReturnType<typeof usePlaylists>["manual"];
}

function SourceList({ source, data, manual }: ListProps) {
  const { go } = useRoute();
  // A phone folder lists all its files, the ones waiting in Unresolved too.
  // On a server, a folder's rows are the phone's own tracks.
  const phoneRows = usePhoneItems(source.type === "folder" && !isPhoneLibrary());
  const all = useMemo(() => (source.type !== "folder" ? data.items : isPhoneLibrary() ? [...data.items, ...data.unresolved] : phoneRows), [source.type, data.items, data.unresolved, phoneRows]);
  const v = useVisible(source, all);
  const folders = usePhoneFolders();
  const canReorder = v.manualOrder && !v.narrowed && v.visible.length > 1;
  const playlistId = source.type === "playlist" ? source.id : null;
  // Asked for by this list's menu, or by its row in the sidebar; it ends with the list.
  const reordering = useLibraryUi((s) => playlistId !== null && s.reorderPlaylistId === playlistId);
  const setReordering = (on: boolean) => useLibraryUi.setState({ reorderPlaylistId: on ? playlistId : null });
  useEffect(() => () => {
    if (playlistId && useLibraryUi.getState().reorderPlaylistId === playlistId) useLibraryUi.setState({ reorderPlaylistId: null });
  }, [playlistId]);
  const label =
    source.type === "all" ? "Browse" : source.type === "favorites" ? "Favorites" : source.type === "offline" ? "Kept Offline" : source.type === "stats" ? "From Your Stats" : source.type === "folder" ? (folders.find((f) => f.key === source.id)?.name ?? "Folder") : (v.playlist?.name ?? "Playlist");
  const gone = source.type === "playlist" && v.playlistStatus === "error";
  useEffect(() => {
    // The Library opened on a playlist that is not there (deleted, or from another library at this address).
    if (gone && playlistId && useStartView.getState().view === `playlist:${playlistId}`) setStartView("all");
  }, [gone, playlistId]);

  if (data.status === "error") {
    return (
      <EmptyState
        icon={<CircleAlert aria-hidden />}
        title="Could not load the library"
        description={data.error instanceof Error ? data.error.message : "Failed to load library."}
        action={<Button variant="secondary" onClick={() => void data.refetch()}>Retry</Button>}
      />
    );
  }
  if (source.type === "playlist" && v.playlistStatus === "error") {
    return (
      <EmptyState
        icon={<ListX aria-hidden />}
        title="Playlist not found"
        description="It may have been deleted."
        action={<Button variant="secondary" onClick={() => go(paths.all)}>Back to Browse</Button>}
      />
    );
  }
  const loading = data.status === "pending" || v.playlistStatus === "pending";
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Browse has its cover row; every other list has the shared header. */}
      {source.type === "all" ? <BrowseBand items={data.items} /> : !loading && <SourceHeader source={source} tracks={v.visible} all={v.all} playlist={v.playlist} onReorder={canReorder ? () => setReordering(true) : undefined} />}
      {reordering && canReorder ? <ReorderBar onDone={() => setReordering(false)} /> : <LibraryToolbar items={data.items} v={v} playlistOrder={v.playlist?.kind === "manual" || (v.playlist?.kind === "dynamic" && !!v.playlist.sort?.field)} />}
      {loading ? <TrackListSkeleton /> : <TrackList v={v} libraryCount={data.items.length} contextLabel={label} manualPlaylists={manual} reordering={reordering} />}
    </div>
  );
}

/** `#/library[/...]`: sources sidebar, toolbar and track list. On a phone the sidebar is a collapsible picker and
 *  `#app-main` scrolls instead of the page. */
export function LibraryView() {
  const { rest } = useRoute();
  const serverSave = useServerSaveMode();
  if (serverSave) return <LibraryScreens />;
  // Without a library (the desktop app before a folder is chosen, Browser Download mode): only a share link's page.
  const screen = parseScreen(rest);
  return screen.kind === "link" ? <div className="mx-auto w-full max-w-3xl"><LinkView link={screen.link} /></div> : null;
}

/** The open page beside (on a phone: under) the sources. Its address comes from the scope LibraryScreens puts around it. */
const ScreenBody = memo(function ScreenBody() {
  const { rest } = useRoute();
  const key = rest.join("/");
  const screen = parseScreen(rest);
  const data = useLibrary();
  const { manual } = usePlaylists();
  const canEdit = useCanEdit();

  // Each screen starts at the top.
  useEffect(() => {
    document.getElementById("app-main")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [key]);

  switch (screen.kind) {
    case "list": return <SourceList key={key} source={screen.source} data={data} manual={manual} />;
    case "trash": return canEdit || APP_BUILD ? <TrashScreen /> : null; // else LibraryScreens goes to Browse
    case "unresolved": return canEdit ? <UnresolvedScreen /> : null;
    case "browse": return <BrowseScreen key={key} field={screen.field} value={screen.value} />;
    case "batch": return null; // redirects (LibraryScreens)
    case "link": return <LinkView key={key} link={screen.link} />;
    case "shared": return <SharedLinkView key={key} token={screen.token} items={[...data.items, ...data.unresolved]} manualPlaylists={manual} />; // those in Unresolved too, which guests do not see
  }
});

function LibraryScreens() {
  const { rest } = useRoute();
  const mobile = useIsMobile();
  const screen = parseScreen(rest);
  const data = useLibrary();
  const { playlists, status: plStatus } = usePlaylists();

  useEffect(() => {
    if (!mobile) return;
    document.documentElement.setAttribute("data-lib-locked", "");
    return () => document.documentElement.removeAttribute("data-lib-locked");
  }, [mobile]);

  // Remember the last list-like screen so the editor and batch edit return to it.
  const patchUi = useLibraryUi((st) => st.patch);
  const key = rest.join("/");
  useEffect(() => {
    if (screen.kind === "link") patchUi({ returnPath: paths.link(screen.link) }); // its address is one step, slashes and all
    else if (screen.kind !== "edit" && screen.kind !== "batch") patchUi({ returnPath: key ? `library/${key.split("/").map(encodeURIComponent).join("/")}` : "library" });
  }, [screen, key, patchUi]);

  // The old #/library/batch link: back to the last list, with the Batch Edit dialog open over it.
  const canEdit = useCanEdit();
  const returnPath = useLibraryUi((st) => st.returnPath);
  const batchOpen = useLibraryUi((st) => st.batchOpen);
  useEffect(() => {
    if (screen.kind !== "batch") return;
    if (canEdit) patchUi({ batchOpen: true });
    replaceWith(returnPath);
  }, [screen.kind, returnPath, patchUi, canEdit]);
  // Not a listener's places (SET-45), also when the address is typed.
  const notTheirs = !canEdit && ((screen.kind === "trash" && !APP_BUILD) || screen.kind === "unresolved");
  useEffect(() => { if (notTheirs) replaceWith(paths.all); }, [notTheirs]);

  // A list picked in the sources renders in the background (VIS-26), so the picker closes smoothly. Any other way here
  // renders at once, or the previous list would flash.
  const address = ["#/library", ...rest.map(encodeURIComponent)].join("/"); // as `paths` writes it
  const behind = useDeferredValue(address);
  const [picked, setPicked] = useState("");
  if (picked && picked === address && behind === address) setPicked("");
  const shown = picked === address ? behind : address;
  const scope = useMemo(() => fixedScope("library", shown), [shown]);

  return (
    <div className={mobile ? "flex min-w-0 flex-col gap-4" : "flex min-w-0 flex-row items-start gap-5"}>
      <SourcesSidebar
        screen={screen}
        items={data.items}
        unresolvedCount={data.unresolved.length}
        playlists={playlists}
        playlistsLoaded={plStatus !== "pending"}
        onPick={(path) => setPicked(`#/${path}`)}
      />
      <div className="min-w-0 flex-1"><PageScope.Provider value={scope}><ScreenBody /></PageScope.Provider></div>
      {canEdit && <BatchDialog open={batchOpen} onOpenChange={(o) => patchUi({ batchOpen: o })} />}
      <PlaylistAddTracks />
      <GroupDialog />
      <SharedDialogs items={data.items} playlists={playlists} />
    </div>
  );
}
