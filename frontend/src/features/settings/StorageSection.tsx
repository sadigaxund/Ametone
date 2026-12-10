import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Input, SegmentedControl, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { confirm } from "@/app/confirm";
import { useConfig } from "@/app/configStore";
import { toastInfo } from "@/app/toast";
import { useFilesHere, useKeepAvailable } from "@/features/offline/keep";
import { keptKey } from "@/features/offline/plan";
import { useOfflinePrefs, type OfflinePrefs } from "@/features/offline/prefs";
import { useOffline } from "@/features/offline/store";
import { clearDeviceCache } from "./deviceCache";
import { Desc } from "./Desc";
import { fmtBytes } from "./format";
import { KeptList } from "./KeptList";
import { OfflineMeter } from "./OfflineMeter";
import { InfoLabel } from "./InfoLabel";

const QUALITY = [
  { value: "original" as const, label: "Original" },
  { value: "compact" as const, label: "Compact" },
];
const STREAMING = [
  { value: "original" as const, label: "Original" },
  { value: "compact-on-data" as const, label: "Compact on Data" },
  { value: "compact" as const, label: "Compact" },
];
const NETWORK = [
  { value: "wifi" as const, label: "Wi-Fi Only" },
  { value: "any" as const, label: "Any Network" },
];

/** Storage & Offline for this browser (Settings rework): usage, the device's choices, and what it keeps. */
export function StorageSection() {
  const available = useKeepAvailable();
  const here = useFilesHere();
  const prefs = useOfflinePrefs();
  const usage = useOffline((s) => s.usage);
  const missing = useOffline((s) => s.missingBytes);
  const keptStats = useOffline((s) => s.kept);
  const compact = !!useConfig((s) => s.config?.compact);
  const estimate = useQuery({
    queryKey: ["device", "estimate"],
    queryFn: async () => (navigator.storage?.estimate ? await navigator.storage.estimate() : null),
    refetchInterval: 30_000,
  });
  if (here) {
    return (
      <SettingsSection align="center" title="Storage & Offline" description="This device only.">
        <SettingsRow label="Offline Playback" description={<Desc>Your music is on this device already.</Desc>}>
          <span className="text-sm text-muted">Always</span>
        </SettingsRow>
      </SettingsSection>
    );
  }
  if (!available) {
    return (
      <SettingsSection align="center" title="Storage & Offline" description="This device only.">
        <SettingsRow controlWidth="auto" label={<InfoLabel info="Browsers keep files only for secure pages: open Ametone over HTTPS (for example with tailscale serve) or at localhost. Playing over your home network works either way.">Offline Copies</InfoLabel>} description={<Desc>Music plays from the server as usual. Keeping copies on this device needs Ametone on HTTPS.</Desc>}>
          <span className="text-sm text-muted">Not Available Here</span>
        </SettingsRow>
      </SettingsSection>
    );
  }
  const used = usage.kept + usage.auto;
  const diskFree = estimate.data?.quota != null ? Math.max(0, estimate.data.quota - (estimate.data.usage ?? 0)) : null;
  const waitingItem = prefs.kept.find((k) => keptStats[keptKey(k)]?.waiting);

  const removeAll = async () => {
    const ok = await confirm({
      title: "Clear this device?",
      description: `Frees ${fmtBytes(used)}. Nothing stays kept and automatic copies turn off, so nothing downloads again until you keep something or turn automatic copies back on.`,
      confirmLabel: "Clear",
      destructive: true,
    });
    if (!ok) return;
    await clearDeviceCache();
    toastInfo("Cleared this device", "Automatic copies are off.");
  };

  return (
    // Clear sits on the title's line: SettingsSection has no header actions slot (sadigaxund/my-you-eye#136).
    <div className="relative">
    <Button variant="secondary" size="sm" className="absolute end-0 -top-1" disabled={used === 0} onClick={() => void removeAll()}>Clear</Button>
    <SettingsSection align="center" title="Storage & Offline" description="This device only.">
      <div className="flex min-w-0 flex-col">
        <OfflineMeter kept={usage.kept} auto={usage.auto} budget={prefs.budgetGb * 1024 ** 3} diskFree={diskFree} />
        {missing > 0 && waitingItem && (
          <Alert variant="warning" size="sm" className="mb-2">
            {waitingItem.name} needs {fmtBytes(missing)} more. Raise the budget{compact ? ", switch Offline Quality to Compact" : ""}, or keep fewer items.
          </Alert>
        )}
      </div>
      <SettingsRow label="Offline Budget" controlWidth="auto" description={<Desc>Kept items first, then automatic copies.</Desc>}>
        <BudgetInput value={prefs.budgetGb} onChange={(budgetGb) => prefs.set({ budgetGb })} />
      </SettingsRow>
      <SettingsRow label="Offline Quality" controlWidth="auto" description={<Desc>{compact ? "For everything kept on this device." : "Compact needs ffmpeg with Opus on the server."}</Desc>}>
        <Choice value={prefs.offlineQuality} options={QUALITY} label="Offline quality" disabled={!compact} onChange={(offlineQuality) => prefs.set({ offlineQuality })} />
      </SettingsRow>
      <SettingsRow label="Streaming Quality" controlWidth="auto" description={<Desc>For tracks not on this device.</Desc>}>
        <Choice value={prefs.streamingQuality} options={STREAMING} label="Streaming quality" disabled={!compact} onChange={(streamingQuality) => prefs.set({ streamingQuality })} />
      </SettingsRow>
      <SettingsRow label="Automatic Copies" controlWidth="auto" htmlFor="auto-copies" description={<Desc>Favorites, then most played, then recent.</Desc>}>
        <Switch id="auto-copies" size="sm" checked={prefs.autoCopies} onCheckedChange={(autoCopies) => prefs.set({ autoCopies, autoCopiesChosen: true })} />
      </SettingsRow>
      <SettingsRow label="Download On" controlWidth="auto" description={<Desc>Phones only.</Desc>}>
        <Choice value={prefs.downloadOn} options={NETWORK} label="Download on" onChange={(downloadOn) => prefs.set({ downloadOn })} />
      </SettingsRow>
      <KeptList />
    </SettingsSection>
    </div>
  );
}

function Choice<T extends string>({ value, options, label, disabled, onChange }: {
  value: T; options: { value: T; label: string }[]; label: string; disabled?: boolean; onChange: (v: T) => void;
}) {
  // controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115).
  return <SegmentedControl<T> size="sm" scrollable aria-label={label} options={options} value={value} onValueChange={disabled ? undefined : onChange} />;
}

function BudgetInput({ value, onChange }: { value: OfflinePrefs["budgetGb"]; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft);
    if (draft.trim() !== "" && Number.isFinite(v) && v >= 0 && v <= 4096) onChange(v);
    setDraft(null);
  };
  const field = (
    <Input
      size="sm" type="number" inputMode="decimal" min={0} step={1} aria-label="Offline budget in GB"
      value={draft ?? String(value)} trailing={<span className="text-xs text-muted">GB</span>}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()}
    />
  );
  return <div className="w-28">{field}</div>;
}
