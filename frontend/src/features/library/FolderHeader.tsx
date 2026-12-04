import { useState } from "react";
import { Folder, RefreshCw } from "lucide-react";
import type { LibraryItem } from "@/api";
import { phoneDoc } from "@/api/local/db";
import { addedText, folderKey, scanFolder } from "@/api/local/library";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { BarButton, ListHeader } from "./ListHeader";
import { useCrumbs } from "./crumbs";
import { useListStats } from "./listMeta";
import { usePhoneFolders } from "./phoneFolders";

/** Read one phone folder again (new, changed and removed files), then refresh every list. */
async function rescan(key: string) {
  const d = await phoneDoc();
  const f = d.folders.find((x) => folderKey(x.uri) === key);
  if (!f) return;
  const n = await scanFolder(d, f);
  await queryClient.invalidateQueries();
  toastInfo(addedText(n).replace(/^Added/, "Read"));
}

/** A phone folder's list header (docs/plan.md 9b): Library › Folders, the folder's name, Rescan. */
export function FolderHeader({ id, tracks }: { id: string; tracks: LibraryItem[] }) {
  const { library } = useCrumbs();
  const stats = useListStats(tracks);
  const folder = usePhoneFolders().find((f) => f.key === id);
  const [busy, setBusy] = useState(false);
  return (
    <ListHeader
      crumbs={[library, { label: "Folders" }]} title={folder?.name ?? "Folder"} stats={stats} cover={null}
      fallbackIcon={<Folder aria-hidden />} tracks={tracks}
      middle={
        <BarButton label={busy ? "Reading…" : "Rescan"} onClick={() => {
          if (busy) return;
          setBusy(true);
          rescan(id).catch((e: unknown) => toastError(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false));
        }}>
          <RefreshCw aria-hidden />
        </BarButton>
      }
    />
  );
}
