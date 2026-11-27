import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster, TooltipProvider } from "my-you-eye";
import { queryClient } from "./queryClient";
import { ToastBridge } from "./toast";
import { ConfirmHost } from "./confirm";
import { useRoute } from "./router";
import { useConfig, useServerSaveMode } from "./configStore";
import { Topbar } from "./Topbar";
import { PlaceholderView } from "@/views/PlaceholderView";
import { KitView } from "@/views/KitView";
import { DownloadView } from "@/features/download";
import { LibraryView } from "@/features/library";
import { PlayerChrome } from "@/features/player";

function Shell() {
  const { view, go } = useRoute();
  const status = useConfig((s) => s.status);
  const load = useConfig((s) => s.load);
  const serverSave = useServerSaveMode();

  useEffect(() => {
    void load();
  }, [load]);

  // Library/Settings only exist in server-save mode; fall back once config is known.
  const blocked = (view === "library" || view === "settings") && status !== "idle" && status !== "loading" && !serverSave;
  useEffect(() => {
    if (blocked) go("download");
  }, [blocked, go]);

  return (
    <div className="min-h-full bg-bg text-fg">
      <Topbar view={view} />
      <main id="app-main" className="mx-auto max-w-[var(--shell-max-w)] px-3 pb-[calc(2rem+var(--player-bar-h))] pt-[calc(var(--topbar-h)+var(--safe-top)+1.5rem)] sm:px-6">
        {view === "download" && <DownloadView />}
        {view === "library" && <LibraryView />}
        {view === "settings" && <PlaceholderView name="Settings" />}
        {view === "kit" && <KitView />}
      </main>
      <PlayerChrome />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster placement="bottom-center" mobilePlacement="bottom-center">
          <ToastBridge />
          <Shell />
          <ConfirmHost />
        </Toaster>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
