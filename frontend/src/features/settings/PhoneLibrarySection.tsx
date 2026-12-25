import { DailyStoriesRow, LibraryPrefRows } from "./LibraryPrefRows";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FolderOpen, RefreshCw, Upload } from "lucide-react";
import { Button, SettingsRow, SettingsSection } from "my-you-eye";
import { isPhoneLibrary } from "@/api/server";
import { phoneDoc } from "@/api/local/db";
import { chooseMusicFolder, lostMusicFolder, rescanAll } from "@/api/local/library";
import { NO_FOLDER_PICKER, usePickers } from "@/api/local/pickers";
import { exportBackup, importBackup } from "@/api/local/backup";
import { confirm } from "@/app/confirm";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";
import { PublicAddressRow } from "./PublicAddressRow";
import { ServerRow } from "./ServerRow";
import { fmtSize } from "@/util/format";

const BACKUP_INFO = "Saves a file you can restore here or on another phone. Your music is not in it: it stays in its folder. Android also keeps its own copy with your phone's backup.";

/** Refresh every list after the phone library changed. */
function useRefresh() {
  const qc = useQueryClient();
  // full-refetch: the phone library's folders changed: any number of its tracks (read on the device).
  return () => qc.invalidateQueries();
}

/** Settings › Library in the Android app: the Music Folder, which is always there, and the server, connected or not. */
export function PhoneLibrarySection() {
  const refresh = useRefresh();
  const [busy, setBusy] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const phone = isPhoneLibrary();
  const has = usePickers();
  const { data } = useQuery({
    queryKey: ["phone-folders"],
    queryFn: async () => {
      const d = await phoneDoc();
      const f = d.folders[d.folders.length - 1] ?? null;
      const mine = f ? d.tracks.filter((t) => t.folder === f.uri) : [];
      return { folder: f, count: mine.length, bytes: mine.reduce((sum, t) => sum + (t.size || 0), 0), lost: !!(await lostMusicFolder()) };
    },
  });
  const folder = data?.folder ?? null;
  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await fn();
      await refresh();
    } catch (e) {
      toastFail("That did not work", "Phone library action failed", e);
    } finally {
      setBusy(null);
    }
  };

  const music = (
      <SettingsRow label="Music Folder" controlWidth="auto" description={<Desc>{!has.folder ? `${NO_FOLDER_PICKER} ${phone ? "Connect to a server to play your music." : "Your music comes from the server."}` : folder ? (data?.lost ? `${folder.name} · The app can no longer read it. Choose the folder again.` : `${(data?.count ?? 0).toLocaleString()} track${data?.count === 1 ? "" : "s"}${data?.bytes ? ` · ${fmtSize(data.bytes)}` : ""}`) : "Your music on this phone, and where imports go. Files stay where they are."}</Desc>}>
        <Button variant="secondary" size="sm" loading={busy === "add"} disabled={!!busy || !has.folder}
          onClick={() => void (folder
            ? confirm({ title: "Use another folder?", description: "The app reads the new folder instead. Files stay on the phone. Plays and edits of this folder's tracks go, unless you choose the same folder again.", confirmLabel: "Choose Folder" })
            : Promise.resolve(true)).then((ok) => { if (ok) void run("add", async () => { const n = await chooseMusicFolder(); if (n !== null) toastInfo(n ? `Added ${n} track${n === 1 ? "" : "s"}` : "Music Folder chosen, it has no music yet"); }); })}>
          <FolderOpen aria-hidden /> {folder ? "Change Folder" : "Choose Folder"}
        </Button>
      </SettingsRow>
  );

  if (!phone) {
    return (
      <SettingsSection align="center" controlSize="auto" title="Library" description="Where your tracks and playlists live.">
        {music}
        <ServerRow />
        <PublicAddressRow />
        <DailyStoriesRow />
        <LibraryPrefRows />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection align="center" controlSize="auto" title="Library" description="On this phone.">
      {music}
      <ServerRow />
      <DailyStoriesRow />
      {folder && (
        <SettingsRow label="Rescan" controlWidth="auto" description={<Desc>Read new, changed and removed files.</Desc>}>
          <Button variant="secondary" size="sm" loading={busy === "scan"} disabled={!!busy} onClick={() => void run("scan", rescanAll)}><RefreshCw aria-hidden /> Rescan</Button>
        </SettingsRow>
      )}
      <SettingsRow label={<InfoLabel info={BACKUP_INFO}>Backup</InfoLabel>} controlWidth="auto" description={<Desc>{has.save && has.get ? "Playlists, Favorites, plays and tag edits." : "This device has no file picker for backups."}</Desc>}>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" loading={busy === "export"} disabled={!!busy || !has.save}
            onClick={() => void run("export", async () => { if (await exportBackup()) toastInfo("Backup saved"); })}>
            <Download aria-hidden /> Export
          </Button>
          <Button variant="secondary" size="sm" loading={busy === "import"} disabled={!!busy || !has.get} onClick={() => fileInput.current?.click()}>
            <Upload aria-hidden /> Import
          </Button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              void confirm({ title: "Restore this backup?", description: "This phone's playlists, Favorites, plays and tag edits are replaced by the backup's.", confirmLabel: "Restore", destructive: true })
                .then((ok) => { if (ok) void run("import", async () => {
                  const r = await importBackup(file);
                  toastInfo(r.unreadable.length ? "Restored. Some folders need to be picked again" : `Restored ${r.tracks} tracks`);
                }); });
            }} />
        </div>
      </SettingsRow>
      <LibraryPrefRows />
    </SettingsSection>
  );
}
