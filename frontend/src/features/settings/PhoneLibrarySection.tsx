import { DailyStoriesRow, LibraryPrefRows } from "./LibraryPrefRows";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FolderOpen, RefreshCw, Server, Upload } from "lucide-react";
import { Button, SettingsRow, SettingsSection } from "my-you-eye";
import { isPhoneLibrary, isProcessing, serverLink } from "@/api/server";
import { AppAddresses } from "./AppAddresses";
import { phoneDoc } from "@/api/local/db";
import { chooseMusicFolder, lostMusicFolder, rescanAll } from "@/api/local/library";
import { exportBackup, importBackup } from "@/api/local/backup";
import { confirm } from "@/app/confirm";
import { openConnect, switchToPhoneLibrary } from "@/app/connect";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { Desc } from "./Desc";

/** Refresh every list after the phone library changed. */
function useRefresh() {
  const qc = useQueryClient();
  // full-refetch: the phone library's folders changed: any number of its tracks (read on the device).
  return () => qc.invalidateQueries();
}

/**
 * Settings › Library in the Android app (docs/plan.md phase 9, 15.4b). The phone's one music folder (everything in it
 * is the phone's library; imports are copied into it), Rescan, Backup and Connect to a Server. With a server: the
 * same folder (shown as On This Phone beside the server's library) and the way back to the phone's own library.
 */
export function PhoneLibrarySection() {
  const refresh = useRefresh();
  const [busy, setBusy] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const phone = isPhoneLibrary();
  const host = serverLink().base.replace(/^https?:\/\//, "");
  const { data } = useQuery({
    queryKey: ["phone-folders"],
    queryFn: async () => {
      const d = await phoneDoc();
      const f = d.folders[d.folders.length - 1] ?? null;
      return { folder: f, count: f ? d.tracks.filter((t) => t.folder === f.uri).length : 0, lost: !!(await lostMusicFolder()) };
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

  if (!phone) {
    return (
      <SettingsSection align="center" title="Library" description="Where your tracks and playlists live.">
        <SettingsRow label="Server" controlWidth="auto" description={<Desc>{host}</Desc>}>
          <Button variant="secondary" size="sm" onClick={openConnect}>Change Server</Button>
        </SettingsRow>
        <AppAddresses />
        <DailyStoriesRow />
      <SettingsRow label="Music Folder" controlWidth="auto" description={<Desc>{folder ? (data?.lost ? `${folder.name} · The app can no longer read it. Choose the folder again.` : `${folder.name} · ${data?.count ?? 0} tracks. Beside the server's library.`) : "Your music on this phone, and where imports go. Files stay where they are."}</Desc>}>
        <Button variant="secondary" size="sm" loading={busy === "add"} disabled={!!busy}
          onClick={() => void (folder
            ? confirm({ title: "Use another folder?", description: "The app reads the new folder instead. Files stay on the phone. Plays and edits of this folder's tracks go, unless you choose the same folder again.", confirmLabel: "Choose Folder" })
            : Promise.resolve(true)).then((ok) => { if (ok) void run("add", async () => { const n = await chooseMusicFolder(); if (n !== null) toastInfo(n ? `Added ${n} track${n === 1 ? "" : "s"}` : "Music Folder chosen, it has no music yet"); }); })}>
          <FolderOpen aria-hidden /> {folder ? "Change Folder" : "Choose Folder"}
        </Button>
      </SettingsRow>
        <SettingsRow label="This Phone's Library" controlWidth="auto" description={<Desc>Play your Music Folder on this phone, without the server.</Desc>}>
          <Button variant="secondary" size="sm" onClick={() => void confirm({ title: "Use this phone's library?", description: "The app leaves the server. You can connect again any time.", confirmLabel: "Use Phone Library" }).then((ok) => { if (ok) switchToPhoneLibrary(); })}>
            Use Phone Library
          </Button>
        </SettingsRow>
        <LibraryPrefRows />
      </SettingsSection>
    );
  }
  return (
    <SettingsSection align="center" title="Library" description="On this phone.">
        <DailyStoriesRow />
      <SettingsRow label="Music Folder" controlWidth="auto" description={<Desc>{folder ? (data?.lost ? `${folder.name} · The app can no longer read it. Choose the folder again.` : `${folder.name} · ${data?.count ?? 0} tracks. Imports are copied here.`) : "Your music on this phone, and where imports go. Files stay where they are."}</Desc>}>
        <Button variant="secondary" size="sm" loading={busy === "add"} disabled={!!busy}
          onClick={() => void (folder
            ? confirm({ title: "Use another folder?", description: "The app reads the new folder instead. Files stay on the phone. Plays and edits of this folder's tracks go, unless you choose the same folder again.", confirmLabel: "Choose Folder" })
            : Promise.resolve(true)).then((ok) => { if (ok) void run("add", async () => { const n = await chooseMusicFolder(); if (n !== null) toastInfo(n ? `Added ${n} track${n === 1 ? "" : "s"}` : "Music Folder chosen, it has no music yet"); }); })}>
          <FolderOpen aria-hidden /> {folder ? "Change Folder" : "Choose Folder"}
        </Button>
      </SettingsRow>
      {folder && (
        <SettingsRow label="Rescan" controlWidth="auto" description={<Desc>Read new, changed and removed files.</Desc>}>
          <Button variant="secondary" size="sm" loading={busy === "scan"} disabled={!!busy} onClick={() => void run("scan", rescanAll)}><RefreshCw aria-hidden /> Rescan</Button>
        </SettingsRow>
      )}
      <SettingsRow label="Backup" controlWidth="auto" description={<Desc>Android keeps a backup with your phone's. A file holds playlists, Favorites, plays and tag edits. The music stays in its folders.</Desc>}>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" loading={busy === "export"} disabled={!!busy}
            onClick={() => void run("export", async () => { if (await exportBackup()) toastInfo("Backup saved"); })}>
            <Download aria-hidden /> Export
          </Button>
          <Button variant="secondary" size="sm" loading={busy === "import"} disabled={!!busy} onClick={() => fileInput.current?.click()}>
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
      {isProcessing() ? (
        // One Server part for either kind of server (mock part 2, 2026-12-08): the line says which kind this is.
        <>
          <SettingsRow label="Server" controlWidth="auto" description={<Desc>{`Plugin Only: ${host}. Links and effects work through it, and what you save goes into your Music Folder.`}</Desc>}>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={openConnect}>Change Server</Button>
              <Button variant="secondary" size="sm" onClick={() => void confirm({ title: "Disconnect from the server?", description: "Import goes back to this phone's files only. Your library stays as it is.", confirmLabel: "Disconnect" }).then((ok) => { if (ok) switchToPhoneLibrary(); })}>
                Disconnect
              </Button>
            </div>
          </SettingsRow>
          <AppAddresses />
        </>
      ) : (
        <SettingsRow label="Server" controlWidth="auto" description={<Desc>Effects, link import and sharing need an Ametone server.</Desc>}>
          <Button variant="secondary" size="sm" onClick={openConnect}><Server aria-hidden /> Connect to a Server</Button>
        </SettingsRow>
      )}
      <LibraryPrefRows />
    </SettingsSection>
  );
}
