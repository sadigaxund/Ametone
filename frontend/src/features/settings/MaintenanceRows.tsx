import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, SettingsRow } from "my-you-eye";
import { discoverLibrary, rebuildLibrary } from "@/api";
import { confirm } from "@/app/confirm";
import { useIsAdmin } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid } from "@/app/toastFail";
import { libraryKey } from "@/features/library/data";
import { Desc } from "./Desc";
import { plural } from "./format";
import { InfoLabel } from "./InfoLabel";

type Job = "scan" | "rebuild";

/**
 * Index repair and adoption of files added outside the app. Look for New Files always includes subfolders (owner, 2026-12-05: imports
 * keep their folders; hidden folders, indexed files and exact copies are skipped, so the app's own files never come in). Part of Server
 * Storage since 2026-12-04 (Maintenance merged in); neither touches audio files.
 */
export function MaintenanceRows() {
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const [job, setJob] = useState<Job | null>(null);

  async function run(which: Job, task: () => Promise<string>, failure: string) {
    setJob(which);
    try {
      // toast-passthrough: the task returns a fixed sentence with a count
      toastInfo(await task());
      // full-refetch: a library task (rebuild, clean-up, discovery) changes any number of tracks on the server.
      await qc.invalidateQueries({ queryKey: libraryKey });
    } catch (e) {
      // toast-passthrough: the server's short reason for a refusal, else the caller's fixed sentence
      toastError(serverSaid(e, failure));
    } finally {
      setJob(null);
    }
  }

  const discover = () =>
    run("scan", async () => `Found ${plural((await discoverLibrary(true)).discovered, "file")}`, "Looking for new files failed");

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
    <>
      <SettingsRow label="Look for New Files" controlWidth="auto" description={<Desc>Adds untracked audio, subfolders included.</Desc>}>
        <Button variant="secondary" size="sm" className="w-20" loading={job === "scan"} disabled={!admin || job !== null} onClick={() => void discover()}>
          Look
        </Button>
      </SettingsRow>
      <SettingsRow label={<InfoLabel info="Rebuilds the search index from each track's metadata file. Audio files are never touched.">Rebuild Index</InfoLabel>} controlWidth="auto" description={<Desc>Rereads every track&apos;s metadata file.</Desc>}>
        <Button variant="secondary" size="sm" className="w-20" loading={job === "rebuild"} disabled={!admin || job !== null} onClick={() => void rebuild()}>
          Rebuild
        </Button>
      </SettingsRow>
    </>
  );
}
