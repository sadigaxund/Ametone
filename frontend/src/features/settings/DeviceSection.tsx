import { useState } from "react";
import { Button, SegmentedControl, SettingsRow, SettingsSection } from "my-you-eye";
import { setUiScale, UI_SCALES, useUiScale, type UiScale } from "@/app/uiScale";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { clearDeviceCache, useDeviceCache } from "./deviceCache";

const SCALE_OPTIONS = UI_SCALES.map((v) => ({ value: v, label: v === "auto" ? "Auto" : `${v}%` }));

/** Settings for this browser only: interface size and the offline audio cache (service worker). */
export function DeviceSection() {
  const device = useDeviceCache();
  const scale = useUiScale();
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
    <SettingsSection title="This Device" description="Saved in this browser only.">
      {/* controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115). */}
      <SettingsRow label="Interface Size" controlWidth="auto" description="Scales all text and controls. Auto: larger on very wide screens.">
        <SegmentedControl<UiScale> size="sm" scrollable aria-label="Interface size" options={SCALE_OPTIONS} value={scale} onValueChange={setUiScale} />
      </SettingsRow>
      {/* Inactive: the reason goes in the row's own description (a separate line got a section divider). */}
      <SettingsRow
        label="Device Cache"
        description={device.active ? `Hot tracks kept for offline playback: ${device.stat}.` : "Inactive: offline playback needs HTTPS (e.g. tailscale serve) or localhost."}
      >
        <Button variant="secondary" loading={busy} onClick={() => void clear()}>
          Clear device cache
        </Button>
      </SettingsRow>
    </SettingsSection>
  );
}
