import { DailyStoriesRow, LibraryPrefRows } from "./LibraryPrefRows";
import { useServerSaveMode } from "@/app/configStore";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, SegmentedControl, SettingsRow, SettingsSection } from "my-you-eye";
import { getConfig } from "@/api";
import { confirm } from "@/app/confirm";
import { desktop } from "@/app/desktop";
import { toastFail } from "@/app/toastFail";
import { Desc } from "./Desc";
import { ServerList } from "./ServerList";
import { AppAddresses } from "./AppAddresses";
import { REMOTE_PAGE } from "@/app/appBuild";
import { ServerSignIn } from "./ServerSignIn";

type Where = "computer" | "server";
const WHERE = [
  { value: "computer" as const, label: "This Computer" },
  { value: "server" as const, label: "Ametone Server" },
];

/**
 * Where the library lives: a music folder on this computer, or an Ametone server reached at one of several addresses
 * (each with its own Access token, tested every minute). The folder choice is the desktop shell's (it restarts the
 * backend); the server list is the backend's. Outside the desktop app only the server list shows (remote mode).
 */
export function LibrarySection() {
  const lib = useQuery({ queryKey: ["desktop", "library"], queryFn: () => desktop!.getLibrary(), enabled: !!desktop });
  const config = useQuery({ queryKey: ["config", "library"], queryFn: getConfig, refetchInterval: 10_000 });
  const remote = config.data?.library?.mode === "remote" ? config.data.library : null;
  const dir = lib.data?.libraryDir ?? null;
  const [picked, setPicked] = useState<Where | null>(null);
  const [busy, setBusy] = useState(false);
  const library = useServerSaveMode();
  if (!desktop && !remote && !library) return null;
  const where: Where = picked ?? (dir ? "computer" : "server");

  async function apply(next: string | null) {
    setBusy(true);
    try {
      await desktop!.setLibrary(next); // restarts the backend; the window reloads
    } catch (e) {
      toastFail("Could not change the library", "Set library failed", e);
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
        title: "Use an Ametone server?",
        description: "The app restarts and stops using this computer's music folder. The folder is not changed.",
        confirmLabel: "Switch",
      });
      if (ok) await apply(null);
      return;
    }
    setPicked(next); // to "This computer": the folder row asks for a folder
  }

  return (
    <SettingsSection align="center" title="Library" controlWidth="lg" description="Where your tracks and playlists live.">
      {/* The web client talks to its server at another address, like the app: the same address list. */}
      {REMOTE_PAGE && !desktop && <AppAddresses />}
      <DailyStoriesRow />
      {/* Full width of the section's control column, so it lines up with Change Folder below (owner, 2026-12-04). */}
      {desktop && (
        <SettingsRow label="Location" description={<Desc>Switching restarts the app.</Desc>}>
          <SegmentedControl<Where> size="md" fullWidth aria-label="Library location" options={WHERE} value={where}
            onValueChange={(v) => void switchTo(v)} />
        </SettingsRow>
      )}
      {!desktop && !remote ? null : where === "computer" ? (
        <SettingsRow label="Music Folder" description={<Desc>{dir ?? "No folder chosen yet."}</Desc>}>
          <Button variant={dir ? "secondary" : "primary"} size="sm" loading={busy} onClick={() => void choose()}>
            {dir ? "Change Folder…" : "Choose Folder…"}
          </Button>
        </SettingsRow>
      ) : (
        <>
          <ServerList />
          <ServerSignIn />
        </>
      )}
      <LibraryPrefRows />
    </SettingsSection>
  );
}
