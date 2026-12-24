import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isPhoneLibrary } from "@/api/server";
import { useCanEdit } from "@/app/configStore";
import { linkMatches } from "@/api/local/links";
import { useLibrary } from "./data";
import { onServer, uploadPhone } from "./uploadPhone";
import { CloudUpload, RefreshCw, Smartphone } from "lucide-react";
import type { LibraryItem } from "@/api";
import { phoneDoc } from "@/api/local/db";
import { folderKey, scanFolder } from "@/api/local/library";
import { queryClient } from "@/app/queryClient";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { BarButton, ListHeader } from "./ListHeader";
import { useCrumbs } from "./crumbs";
import { useListStats } from "./listMeta";
import { usePhoneFolders } from "./phoneFolders";
import { fmtSize } from "@/util/format";

/** Read one phone folder again (new, changed and removed files), then refresh every list. */
async function rescan(key: string) {
  const d = await phoneDoc();
  const f = d.folders.find((x) => folderKey(x.uri) === key);
  if (!f) return;
  const n = await scanFolder(d, f);
  // full-refetch: a rescan of the Music Folder can change any number of the phone's tracks (read on the device).
  await queryClient.invalidateQueries();
  toastInfo(n ? `Read ${n} track${n === 1 ? "" : "s"}` : "No audio files found in that folder");
}

/** A phone folder's list header: Library › Folders, the folder's name, Rescan. */
export function FolderHeader({ id, tracks, all }: { id: string; tracks: LibraryItem[]; all: LibraryItem[] }) {
  const { library } = useCrumbs();
  const stats = useListStats(all);
  const folder = usePhoneFolders().find((f) => f.key === id);
  const [busy, setBusy] = useState(false);
  // On a server: which of these files the server has, and Upload for the rest.
  const server = !isPhoneLibrary();
  const canEdit = useCanEdit();
  const serverItems = useLibrary().items;
  useEffect(() => {
    // full-refetch: linked phone files to any number of server tracks (the phone's lists, read on the device).
    if (server && serverItems.length) void linkMatches(serverItems).then((n) => { if (n) void queryClient.invalidateQueries(); });
  }, [server, serverItems]);
  const up = server ? all.filter((t) => onServer(t.track_id)).length : 0;
  const [sending, setSending] = useState(false);
  // The files' own sizes, as Settings counts them; the server's list of sizes knows nothing of them.
  const { data: sizes } = useQuery({ queryKey: ["phone-folders", "sizes"], queryFn: async () => new Map((await phoneDoc()).tracks.map((t) => [t.id, t.size])) });
  const bytes = all.reduce((sum, t) => sum + (sizes?.get(Math.abs(t.id)) ?? 0), 0);
  const size = { label: "Size", value: bytes ? fmtSize(bytes) : "" };
  const shownStats = server ? [...stats.slice(0, 2), { label: "On the Server", value: `${up} / ${all.length}` }, size] : stats.map((s) => (s.label === "Size" ? size : s));
  return (
    <ListHeader
      crumbs={[library]} kind="Built-in" info="The music files in this phone's folder, played straight from it." title="Music Folder" sub={folder?.name} stats={shownStats} cover={null}
      fallbackIcon={<Smartphone aria-hidden />} tracks={tracks}
      middle={
        <BarButton label={busy ? "Reading…" : "Rescan"} onClick={() => {
          if (busy) return;
          setBusy(true);
          rescan(id).catch((e: unknown) => toastFail("Could not read that folder", "Rescan failed", e)).finally(() => setBusy(false));
        }}>
          <RefreshCw aria-hidden />
        </BarButton>
      }
      extra={server && canEdit && up < all.length ? (
        <BarButton label={sending ? "Uploading…" : "Upload Folder to Server"} onClick={() => {
          if (sending) return;
          setSending(true);
          void uploadPhone(all.filter((t) => !onServer(t.track_id)).map((t) => -t.id)).finally(() => setSending(false));
        }}>
          <CloudUpload aria-hidden />
        </BarButton>
      ) : undefined}
    />
  );
}
