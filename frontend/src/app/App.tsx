import { ImportReview } from "@/features/library/ImportReview";
import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "my-you-eye";
import { queryClient } from "./queryClient";
import { ToastHost } from "./toast";
import { AdjustHost } from "@/features/picture/AdjustPicture";
import { ConfirmHost } from "./confirm";
import { replaceWith, useRoute } from "./router";
import { KeptPages } from "./KeptPages";
import { useCanEdit, useConfig, useServerSaveMode, useSettingsAvailable } from "./configStore";
import { Topbar } from "./Topbar";
import { Backdrop } from "@/features/backdrop/Backdrop";
import { startAmbient } from "@/features/ambient/engine";
import { KitView } from "@/views/KitView";
import { ImportPage } from "@/features/download";
import { LibraryView } from "@/features/library";
import { PlayerChrome } from "@/features/player";
import { StudyView } from "@/features/study";
import { StudyFull } from "@/features/study/StudyFull";
import { startStudy } from "@/features/study/study";
import { SettingsView } from "@/features/settings";
import { DailyStories, StatsView } from "@/features/stats";
import { SetupDialog } from "@/features/settings/SetupPrompt";
import { SIGNED_OUT_EVENT } from "@/api";
import { SignIn } from "./SignIn";
import { ShareDialog } from "@/features/share/ShareDialog";
import { REMOTE_PAGE } from "./appBuild";
import { useConnect } from "./connect";
import { FolderAwayBanner } from "./FolderAwayBanner";
import { CompatBanner } from "./CompatBanner";
import { StatusPill } from "./StatusPill";
import { startStretch } from "./stretch";
import { FirstStart } from "./FirstStart";
import { AddToSheet } from "@/features/library/AddToSheet";
import { NewPlaylistName } from "@/features/library/NewPlaylistName";
import { MenuSheet } from "@/features/library/MenuSheet";
import { FolderAccessBanner } from "@/features/library/FolderAccessBanner";
import { FolderQuestion } from "@/features/library/FolderQuestion";
import { useAccent } from "@/features/backdrop/accent";
import { useSurfaceLook } from "@/features/surface/useSurfaceLook";
import { useLogoIcons } from "@/app/Logo";
import { serverLink } from "@/api";
import { desktop } from "./desktop";
import { MiniWindow } from "@/features/mini/MiniWindow";
import { DetailsWindow } from "@/features/details/DetailsWindow";
import { followPending } from "@/features/details/many/pending";
import { followQueue } from "@/features/download/source/importQueue";
import { startShortcuts } from "./shortcuts";
import { startKeys } from "./keys/start";
import { closeListsOnScroll } from "./closeListsOnScroll";

function Shell() {
  const { view, rest } = useRoute();
  const status = useConfig((s) => s.status);
  const load = useConfig((s) => s.load);
  const serverSave = useServerSaveMode();
  const settings = useSettingsAvailable();

  useEffect(() => {
    void load();
    // A 401 anywhere (the session ended or was revoked): ask the server again, which brings up the sign-in page.
    const out = () => void load();
    window.addEventListener(SIGNED_OUT_EVENT, out);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, out);
  }, [load]);
  const signedOut = useConfig((s) => !!s.config?.auth?.enabled && !s.config.auth.user);
  // The app build has no server of its own: until one answers, it asks for the address (on the sign-in page).
  const noServer = REMOTE_PAGE && (!serverLink().base || status === "failed");
  useEffect(startShortcuts, []); // Space, the arrows, Ctrl+S outside text fields (app/shortcuts.ts)
  useEffect(startKeys, []); // a TV remote, or the arrows after Tab, move the selection (app/keys)
  useEffect(closeListsOnScroll, []); // an open list closes when the page behind it scrolls
  useEffect(startStretch, []); // the Android app: only the content gives way at a page's end (app/stretch.ts)
  useEffect(startAmbient, []); // Background Sound follows the music from here on (it stays silent while off)
  useEffect(startStudy, []); // Study's sound, and who gives way to whom
  useAccent(); // Settings › Display › Accent: Rain Blue, the image's hue or a hue you pick
  useSurfaceLook();
  useLogoIcons(); // the tab and window icons in the same colour

  // Library exists in server-save mode, Settings also in the desktop app; fall back once config is known.
  const known = status !== "idle" && status !== "loading";
  const canEdit = useCanEdit();
  // Links sent for import before a reload: follow them on (features/download/source/importQueue.ts).
  useEffect(() => {
    if (status !== "ready" || !canEdit) return;
    followQueue();
    followPending();
  }, [status, canEdit]);
  // Someone's share link opens without a library too: its guest page alone (LibraryView).
  const linkOnly = view === "library" && rest[0] === "link";
  const editing = view === "import" && rest[0] === "edit"; // a track of a library that is not there
  const blocked = known && ((((view === "library" && !linkOnly) || view === "stats" || editing) && !serverSave) || (view === "settings" && !settings));
  // A listener has no Import: they land in the Library.
  const noImport = known && !canEdit && view === "import" && serverSave;
  useEffect(() => {
    if (noImport) replaceWith("library");
    else if (blocked) replaceWith("import");
  }, [blocked, noImport]);

  const connecting = useConnect((s) => s.open);
  const waiting = useConfig((s) => s.waiting);
  const firstStart = useConfig((s) => !!s.config?.auth?.setup);
  // Nothing but the background until the server has answered: the screens below would ask a
  // server still on its setup card or sign-in for lists it refuses. A reload keeps "ready", so this is the first load.
  if (!known && !noServer && !connecting)
    return (
      <div className="relative isolate min-h-full bg-bg text-fg">
        <Backdrop />
      </div>
    );
  if (waiting && !connecting)
    return (
      <div className="relative isolate min-h-full bg-bg text-fg">
        <Backdrop />
        <main className="mx-auto max-w-xl px-3 pt-[calc(var(--spacing-safe-top)+4rem)]"><FolderAwayBanner /></main>
      </div>
    );
  if (firstStart && !noServer && !connecting)
    return (
      <div className="relative isolate min-h-full bg-bg text-fg">
        <Backdrop />
        <FirstStart />
      </div>
    );
  if (signedOut || noServer || connecting)
    return (
      <div className="relative isolate min-h-full bg-bg text-fg">
        <Backdrop />
        <SignIn />
      </div>
    );
  return (
    // isolate: the rain (z -1) paints above this background and below everything else.
    <div className="relative isolate min-h-full bg-bg text-fg">
      <Backdrop />
      <Topbar view={view} />
      <DailyStories />
      <main id="app-main" className="mx-auto max-w-[var(--shell-max-w)] px-3 pb-[var(--page-end)] pt-[calc(var(--topbar-h)+var(--spacing-safe-top)+1.5rem)] sm:px-6">
        <CompatBanner />
        <FolderAccessBanner />
        <FolderQuestion />
        <KeptPages
          view={view}
          pages={{ import: () => <ImportPage />, library: () => <LibraryView />, study: () => <StudyView />, stats: () => <StatsView />, settings: () => <SettingsView />, kit: () => <KitView /> }}
        />
      </main>
      <PlayerChrome />
      <StudyFull />
      <SetupDialog />
      <ShareDialog />
      <AddToSheet />
      <NewPlaylistName />
      <MenuSheet />
      <DetailsWindow />
      {desktop?.onMini && <MiniWindow />}
      <ImportReview />
      <StatusPill />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <>
          <ToastHost />
          <Shell />
          <AdjustHost />
          <ConfirmHost />
        </>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
