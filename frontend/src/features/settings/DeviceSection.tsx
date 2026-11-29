import { useState } from "react";
import { Button, SettingsRow, SettingsSection } from "my-you-eye";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { clearDeviceCache, useDeviceCache } from "./deviceCache";

/** This browser's offline audio cache (service worker): usage and clear. */
export function DeviceSection() {
  const device = useDeviceCache();
  const [busy, setBusy] = useState(false);

  async function clear() {
    const ok = await confirm({
      title: "Clear device cache?",
      description: "Cached tracks are removed from this device. They are fetched again when played.",
      confirmLabel: "Clear cache",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await clearDeviceCache();
      toastInfo("Device cache cleared");
      await device.refresh();
    } catch {
      toastError("Clear failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection
      title="Device cache"
      description="Hot tracks are prefetched into this browser, so playback works offline and skips the network."
    >
      <SettingsRow label="This device" description={device.stat}>
        <Button variant="secondary" loading={busy} onClick={() => void clear()}>
          Clear device cache
        </Button>
      </SettingsRow>
      {!device.active && (
        <p className="text-xs text-muted">
          Offline playback needs HTTPS. It works when Youtify is served over HTTPS (for example with <code>tailscale serve</code>)
          or on localhost.
        </p>
      )}
    </SettingsSection>
  );
}
