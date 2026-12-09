import { useServerSaveMode } from "@/app/configStore";
import { setStartView, useStartView } from "./startView";
import { SharedLinkView } from "@/features/share/SharedLinkView";
import { LinkView } from "@/features/guest/LinkView";
import { SharedDialogs } from "@/features/share/SharedDialogs";
import { useEffect, useMemo } from "react";
import { Button, EmptyState } from "my-you-eye";
import { CircleAlert, ListX } from "lucide-react";
import { useRoute } from "@/app/router";
import { useCanEdit } from "@/app/configStore";
import { useLibraryUi } from "@/stores/libraryUi";
import { useIsMobile } from "@/util/useMediaQuery";
import { useLibrary, usePlaylists } from "./data";
import { EditScreen } from "./edit/EditScreen";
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

interface ListProps {
  source: ListSource;
  data: ReturnType<typeof useLibrary>;
  playlists: ReturnType<typeof usePlaylists>["playlists"];
}

function SourceList({ source, data, playlists }: ListProps) {
  const { go } = useRoute();
  const patch = useLibraryUi((s) => s.patch);
  // A phone folder lists all its files, the ones waiting in Unresolved too.
  // On a server, a folder's rows are the phone's own tracks (docs/plan.md 9c).
  const phoneRows = usePhoneItems(source.type === "folder" && !isPhoneLibrary());
  const all = useMemo(() => (source.type !== "folder" ? data.items : isPhoneLibrary() ? [...data.items, ...data.unresolved] : phoneRows), [source.type, data.items, data.unresolved, phoneRows]);
  const v = useVisible(source, all);
  const folders = usePhoneFolders();
  // Opening a playlist starts from its own order (a sort picked elsewhere would hide the drag handles).
  const playlistId = source.type === "playlist" ? source.id : null;
  useEffect(() => {
    if (playlistId) patch({ sortField: null });
  }, [playlistId, patch]);
  const label =
    source.type === "all" ? "Browse" : source.type === "favorites" ? "Favorites" : source.type === "offline" ? "Kept Offline" : source.type === "stats" ? "From Your Stats" : source.type === "folder" ? (folders.find((f) => f.key === source.id)?.name ?? "Folder") : (v.playlist?.name ?? "Playlist");
  const manual = playlists.filter((p) => p.kind !== "dynamic");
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
      {/* Browse has its cover row; every other list has the shared header (mock H1 + A2). */}
      {source.type === "all" ? <BrowseBand items={data.items} /> : !loading && <SourceHeader source={source} tracks={v.visible} playlist={v.playlist} />}
      <LibraryToolbar items={data.items} v={v} playlistOrder={v.playlist?.kind === "manual" || (v.playlist?.kind === "dynamic" && !!v.playlist.sort?.field)} />
      {loading ? <TrackListSkeleton /> : <TrackList v={v} libraryCount={data.items.length} contextLabel={label} manualPlaylists={manual} />}
    </div>
  );
}

/**
 * `#/library[/...]`: sources sidebar + toolbar + track list. Mobile (<= 900 px): the sidebar becomes a
 * collapsible picker and the document stops scrolling (`#app-main` scrolls, legacy `body.lib-locked`).
 */
export function LibraryView() {
  const { rest } = useRoute();
  const serverSave = useServerSaveMode();
  if (serverSave) return <LibraryScreens />;
  // Without a library (the desktop app before a folder is chosen, Browser Download mode): only a share link's page.
  const screen = parseScreen(rest);
  return screen.kind === "link" ? <div className="mx-auto w-full max-w-3xl"><LinkView link={screen.link} /></div> : null;
}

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

  // Remember the last list-like screen so the editor and batch edit return to it (legacy kept `currentSource`).
  const patchUi = useLibraryUi((st) => st.patch);
  const key = rest.join("/");
  useEffect(() => {
    if (screen.kind === "link") patchUi({ returnPath: paths.link(screen.link) }); // its address is one step, slashes and all
    else if (screen.kind !== "edit" && screen.kind !== "batch") patchUi({ returnPath: key ? `library/${key.split("/").map(encodeURIComponent).join("/")}` : "library" });
  }, [screen, key, patchUi]);

  // The old #/library/batch link: back to the last list, with the Batch Edit dialog open over it.
  const { go } = useRoute();
  const canEdit = useCanEdit();
  const returnPath = useLibraryUi((st) => st.returnPath);
  const batchOpen = useLibraryUi((st) => st.batchOpen);
  useEffect(() => {
    if (screen.kind !== "batch") return;
    if (canEdit) patchUi({ batchOpen: true });
    go(returnPath);
  }, [screen.kind, returnPath, go, patchUi, canEdit]);

  // Each screen starts at the top (legacy `showView` reset the scroll).
  useEffect(() => {
    document.getElementById("app-main")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [key]);

  let body;
  switch (screen.kind) {
    case "list": body = <SourceList key={key} source={screen.source} data={data} playlists={playlists} />; break;
    case "trash": body = <TrashScreen />; break;
    case "unresolved": body = <UnresolvedScreen />; break;
    case "browse": body = <BrowseScreen key={key} field={screen.field} value={screen.value} />; break;
    case "edit": body = <EditScreen key={key} id={screen.id} />; break;
    case "batch": body = null; break; // redirects (above)
    case "link": body = <LinkView key={key} link={screen.link} />; break;
    case "shared": body = <SharedLinkView key={key} token={screen.token} items={[...data.items, ...data.unresolved]} manualPlaylists={playlists.filter((p) => p.kind !== "dynamic")} />; break; // guests get Unresolved tracks too
  }

  return (
    <div className={mobile ? "flex min-w-0 flex-col gap-4" : "flex min-w-0 flex-row items-start gap-5"}>
      <SourcesSidebar
        screen={screen}
        items={data.items}
        unresolvedCount={data.unresolved.length}
        playlists={playlists}
        playlistsLoaded={plStatus !== "pending"}
      />
      <div className="min-w-0 flex-1">{body}</div>
      {canEdit && <BatchDialog open={batchOpen} onOpenChange={(o) => patchUi({ batchOpen: o })} />}
      <SharedDialogs />
    </div>
  );
}
