import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster, TooltipProvider } from "my-you-eye";
import { queryClient } from "./queryClient";
import { ToastBridge } from "./toast";
import { ConfirmHost } from "./confirm";
import { useRoute } from "./router";
import { useConfig, useServerSaveMode, useSettingsAvailable } from "./configStore";
import { Topbar } from "./Topbar";
import { Backdrop } from "@/features/backdrop/Backdrop";
import { startAmbient } from "@/features/ambient/engine";
import { KitView } from "@/views/KitView";
import { DownloadView } from "@/features/download";
import { LibraryView } from "@/features/library";
import { PlayerChrome } from "@/features/player";
import { SettingsView } from "@/features/settings";
import { DailyStories, StatsView } from "@/features/stats";
import { SetupDialog } from "@/features/settings/SetupPrompt";
import { SIGNED_OUT_EVENT } from "@/api";
import { SignIn } from "./SignIn";
import { ShareDialog } from "@/features/share/ShareDialog";
import { APP_BUILD, REMOTE_PAGE } from "./appBuild";
import { useConnect } from "./connect";
import { AwayBanner } from "./AwayBanner";
import { useImageAccent } from "@/features/backdrop/ImageLayer";
import { serverLink } from "@/api";

function Shell() {
  const { view, go } = useRoute();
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
  useEffect(startAmbient, []); // Background Sound follows the music from here on (it stays silent while off)
  useImageAccent(); // the colour scheme from your own background image, when chosen

  // Library exists in server-save mode, Settings also in the desktop app; fall back once config is known.
  const known = status !== "idle" && status !== "loading";
  const blocked = known && (((view === "library" || view === "stats") && !serverSave) || (view === "settings" && !settings));
  const appImport = known && APP_BUILD && serverSave && view === "import"; // the app imports from Unresolved
  useEffect(() => {
    if (blocked) go("import");
    else if (appImport) go("library/unresolved");
  }, [blocked, appImport, go]);

  const connecting = useConnect((s) => s.open);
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
      <main id="app-main" className="mx-auto max-w-[var(--shell-max-w)] px-3 pb-[calc(2rem+var(--player-bar-h))] pt-[calc(var(--topbar-h)+var(--spacing-safe-top)+1.5rem)] sm:px-6">
        <AwayBanner />
        {view === "import" && <DownloadView />}
        {view === "library" && <LibraryView />}
        {view === "stats" && <StatsView />}
        {view === "settings" && <SettingsView />}
        {view === "kit" && <KitView />}
      </main>
      <PlayerChrome />
      <SetupDialog />
      <ShareDialog />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster placement="top-right" mobilePlacement="top-center">
          <ToastBridge />
          <Shell />
          <ConfirmHost />
        </Toaster>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
