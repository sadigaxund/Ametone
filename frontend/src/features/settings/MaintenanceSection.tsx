import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, SettingsRow, SettingsSection } from "my-you-eye";
import { discoverLibrary, rebuildLibrary } from "@/api";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { libraryKey } from "@/features/library/data";
import { plural } from "./format";

type Job = "top" | "recursive" | "rebuild";

/** Index repair and adoption of files added outside the app. Nothing here touches audio data. */
export function MaintenanceSection() {
  const qc = useQueryClient();
  const [job, setJob] = useState<Job | null>(null);

  async function run(which: Job, task: () => Promise<string>, failure: string) {
    setJob(which);
    try {
      toastInfo(await task());
      await qc.invalidateQueries({ queryKey: libraryKey });
    } catch {
      toastError(failure);
    } finally {
      setJob(null);
    }
  }

  const discover = (recursive: boolean) =>
    run(
      recursive ? "recursive" : "top",
      async () => `Discovered ${plural((await discoverLibrary(recursive)).discovered, "file")}`,
      "Discovery failed",
    );

  async function rebuild() {
    const ok = await confirm({
      title: "Rebuild the index?",
      description: "Re-derives the database from the metadata sidecars and purges stale entries. Audio files are not touched.",
      confirmLabel: "Rebuild index",
    });
    if (!ok) return;
    await run("rebuild", async () => `Re-indexed ${plural((await rebuildLibrary()).indexed, "track")}`, "Rebuild failed");
  }

  return (
    <SettingsSection
      title="Library maintenance"
      description="Index repair and adoption of files added outside the app. Nothing here touches audio data."
    >
      <SettingsRow label="Scan for new files" description="Adopt untracked audio files in the save folder (top level only) as unresolved tracks.">
        <Button variant="secondary" loading={job === "top"} disabled={job !== null} onClick={() => void discover(false)}>
          Scan for new files
        </Button>
      </SettingsRow>
      <SettingsRow label="Scan incl. subfolders" description="Same, but recursive: sweeps every folder under the save dir.">
        <Button variant="secondary" loading={job === "recursive"} disabled={job !== null} onClick={() => void discover(true)}>
          Scan incl. subfolders
        </Button>
      </SettingsRow>
      <SettingsRow
        label="Rebuild index"
        description="Re-derive the database from the metadata sidecars; purges stale entries. Also runs on every server start."
      >
        <Button variant="secondary" loading={job === "rebuild"} disabled={job !== null} onClick={() => void rebuild()}>
          Rebuild index
        </Button>
      </SettingsRow>
    </SettingsSection>
  );
}
