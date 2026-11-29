import { useRemoteLibrary, useServerSaveMode } from "@/app/configStore";
import { DeviceSection } from "./DeviceSection";
import { HotTierSection } from "./HotTierSection";
import { LibrarySection } from "./LibrarySection";
import { MaintenanceSection } from "./MaintenanceSection";
import { PreviewSection } from "./PreviewSection";

/** `#/settings` (server-save mode or the desktop app; the shell redirects otherwise). */
export function SettingsView() {
  const library = useServerSaveMode();
  const remote = useRemoteLibrary();
  return (
    <div className="mx-auto flex min-w-0 max-w-3xl flex-col gap-6">
      <h1 className="m-0 font-display text-xl font-bold">Settings</h1>
      <LibrarySection />
      {library && !remote && <HotTierSection />}
      <PreviewSection />
      <DeviceSection />
      {library && <MaintenanceSection />}
    </div>
  );
}
