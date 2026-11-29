import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, SegmentedControl, SettingsRow, SettingsSection, StatusDot } from "my-you-eye";
import { getConfig, getHotCacheStatus } from "@/api";
import { confirm } from "@/app/confirm";
import { desktop } from "@/app/desktop";
import { toastError } from "@/app/toast";
import { fmtBytes, plural } from "./format";
import { ServerFields } from "./ServerFields";
import { SettingRow } from "./SettingRow";

type Where = "computer" | "server";
const WHERE = [
  { value: "computer" as const, label: "This computer" },
  { value: "server" as const, label: "Youtify server" },
];

/**
 * Where the library lives (mockup L1): a music folder on this computer, or a Youtify server reached over the local
 * network or the internet. The folder choice is the desktop shell's (it restarts the backend); the server fields
 * are backend settings. Outside the desktop app only the server status shows.
 */
export function LibrarySection() {
  const lib = useQuery({ queryKey: ["desktop", "library"], queryFn: () => desktop!.getLibrary(), enabled: !!desktop });
  const config = useQuery({ queryKey: ["config", "library"], queryFn: getConfig, refetchInterval: 10_000 });
  const remote = config.data?.library?.mode === "remote" ? config.data.library : null;
  const dir = lib.data?.libraryDir ?? null;
  const [picked, setPicked] = useState<Where | null>(null);
  const [busy, setBusy] = useState(false);
  if (!desktop && !remote) return null;
  const where: Where = picked ?? (dir ? "computer" : "server");

  async function apply(next: string | null) {
    setBusy(true);
    try {
      await desktop!.setLibrary(next); // restarts the backend; the window reloads
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function choose() {
    const path = await desktop!.chooseFolder();
    if (path) await apply(path);
  }

  async function switchTo(next: Where) {
    if (next === where) return;
    if (next === "server" && dir) {
      const ok = await confirm({
        title: "Use a Youtify server?",
        description: "The app restarts and stops using this computer's music folder. The folder is not changed.",
        confirmLabel: "Switch",
      });
      if (ok) await apply(null);
      return;
    }
    setPicked(next); // to "This computer": the folder row asks for a folder
  }

  return (
    <SettingsSection title="Library" controlWidth="lg" description="Where your tracks and playlists are stored.">
      {desktop && (
        {/* controlWidth auto: segments spill past the border in a fixed column (sadigaxund/my-you-eye#115). */}
        <SettingsRow label="Location" controlWidth="auto" description="Switching restarts the app.">
          <SegmentedControl<Where> size="sm" aria-label="Library location" options={WHERE} value={where}
            onValueChange={(v) => void switchTo(v)} />
        </SettingsRow>
      )}
      {where === "computer" ? (
        <SettingsRow label="Music folder" description={dir ?? "No folder chosen yet."}>
          <Button variant={dir ? "secondary" : "primary"} loading={busy} onClick={() => void choose()}>
            {dir ? "Change folder…" : "Choose folder…"}
          </Button>
        </SettingsRow>
      ) : (
        <>
          {desktop && <ServerFields active={remote?.server ?? null} />}
          <ServerStatus remote={remote} />
        </>
      )}
    </SettingsSection>
  );
}

type Remote = { server: string | null; online: boolean; addresses: string[] } | null;

function ServerStatus({ remote }: { remote: Remote }) {
  const hot = useQuery({ queryKey: ["cache", "status"], queryFn: getHotCacheStatus, enabled: !!remote });
  if (!remote) return null;
  const host = (u: string) => u.replace(/^https?:\/\//, "");
  const [variant, text] = remote.online && remote.server
    ? (["success", `Connected to ${host(remote.server)}`] as const)
    : (["warning", "Offline: only the offline copy plays"] as const);
  return (
    <>
      <SettingsRow label="Status" controlWidth="auto" description="Checked every minute and when the network changes.">
        <span className="flex items-center gap-2 whitespace-nowrap text-sm">
          <StatusDot variant={variant} />
          {text}
        </span>
      </SettingsRow>
      <SettingsRow label="Offline copy" controlWidth="auto" description="Favorites, most played and recent tracks, kept on this computer.">
        <span className="whitespace-nowrap text-sm tabular-nums">
          {hot.data ? `${fmtBytes(hot.data.used)} of ${fmtBytes(hot.data.budget)} · ${plural(hot.data.tracks, "track")}` : "–"}
        </span>
      </SettingsRow>
      <SettingRow settingKey="hot_cache_gb" label="Offline copy size" help="Space on this computer for the offline copy." />
    </>
  );
}
