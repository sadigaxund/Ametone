import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { discoverLibrary, rebuildLibrary } from "@/api";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { libraryKey } from "@/features/library/data";
import { Desc } from "./Desc";
import { plural } from "./format";

type Job = "top" | "recursive" | "rebuild";

/** Index repair and adoption of files added outside the app (Settings rework: one Scan row with a Subfolders switch). */
export function MaintenanceSection() {
  const qc = useQueryClient();
  const [job, setJob] = useState<Job | null>(null);
  const [deep, setDeep] = useState(false);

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
    <SettingsSection title="Maintenance" description="Never touches audio files.">
      <SettingsRow label="Find New Files" controlWidth="auto" description={<Desc>Adds untracked audio as unresolved tracks.</Desc>}>
        <span className="flex items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs text-muted">
            <Switch size="sm" checked={deep} onCheckedChange={setDeep} aria-label="Include subfolders" /> Subfolders
          </label>
          <Button variant="secondary" size="sm" className="w-20" loading={job === "top" || job === "recursive"} disabled={job !== null} onClick={() => void discover(deep)}>
            Scan
          </Button>
        </span>
      </SettingsRow>
      <SettingsRow label="Rebuild Index" controlWidth="auto" description={<Desc>Rereads every track's metadata file.</Desc>}>
        <Button variant="secondary" size="sm" className="w-20" loading={job === "rebuild"} disabled={job !== null} onClick={() => void rebuild()}>
          Rebuild
        </Button>
      </SettingsRow>
    </SettingsSection>
  );
}
