import { DeviceSection } from "./DeviceSection";
import { HotTierSection } from "./HotTierSection";
import { MaintenanceSection } from "./MaintenanceSection";
import { PreviewSection } from "./PreviewSection";

/** `#/settings` (server-save mode only; the shell redirects otherwise). */
export function SettingsView() {
  return (
    <div className="mx-auto flex min-w-0 max-w-3xl flex-col gap-6">
      <h1 className="m-0 font-display text-xl font-bold">Settings</h1>
      <HotTierSection />
      <PreviewSection />
      <DeviceSection />
      <MaintenanceSection />
    </div>
  );
}
