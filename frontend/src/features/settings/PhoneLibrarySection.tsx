import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FolderPlus, RefreshCw, Server, Trash2, Upload } from "lucide-react";
import { Button, SettingsRow, SettingsSection } from "my-you-eye";
import { isPhoneLibrary, serverLink } from "@/api/server";
import { phoneDoc, type PhoneFolder } from "@/api/local/db";
import { addFolder, addedText, removeFolder, rescanAll } from "@/api/local/library";
import { exportBackup, importBackup } from "@/api/local/backup";
import { confirm } from "@/app/confirm";
import { openConnect, switchToPhoneLibrary } from "@/app/connect";
import { toastError, toastInfo } from "@/app/toast";
import { Desc } from "./Desc";

/** Refresh every list after the phone library changed. */
function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

/**
 * Settings › Library in the Android app (docs/plan.md phase 9). Without a server: the folders on this phone (files
 * stay where they are), Rescan, and Connect to a Server. With a server: the way back.
 */
export function PhoneLibrarySection() {
  const refresh = useRefresh();
  const [busy, setBusy] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const phone = isPhoneLibrary();
  const { data } = useQuery({
    queryKey: ["phone-folders"],
    enabled: phone,
    queryFn: async () => {
      const d = await phoneDoc();
      return { folders: [...d.folders], counts: Object.fromEntries(d.folders.map((f) => [f.uri, d.tracks.filter((t) => t.folder === f.uri).length])) as Record<string, number> };
    },
  });
  const folders: PhoneFolder[] = data?.folders ?? [];
  const counts = data?.counts ?? {};
  const run = async (what: string, fn: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await fn();
      await refresh();
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (!phone) {
    return (
      <SettingsSection title="Library" description={`On ${serverLink().base.replace(/^https?:\/\//, "")}.`}>
        <SettingsRow label="This Phone's Library" controlWidth="auto" description={<Desc>Play the folders on this phone, without the server.</Desc>}>
          <Button variant="secondary" size="sm" onClick={() => void confirm({ title: "Use this phone's library?", description: "The app leaves the server; you can connect again any time.", confirmLabel: "Use Phone Library" }).then((ok) => { if (ok) switchToPhoneLibrary(); })}>
            <span className="[text-box:trim-both_cap_alphabetic]">Use Phone Library</span>
          </Button>
        </SettingsRow>
      </SettingsSection>
    );
  }
  return (
    <SettingsSection title="Library" description="On this phone.">
      {folders.map((f) => (
        <SettingsRow key={f.uri} label={f.name} controlWidth="auto" description={<Desc>{`${counts[f.uri] ?? 0} tracks${f.copiedFrom ? " · copied into the app" : ""}`}</Desc>}>
          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${f.name}`} disabled={!!busy}
            onClick={() => void confirm({ title: `Remove "${f.name}"?`, description: f.copiedFrom ? "Its copy in the app is deleted; the original stays on the phone." : "The files stay on the phone; their plays and edits here go.", confirmLabel: "Remove", destructive: true })
              .then((ok) => { if (ok) void run("remove", () => removeFolder(f.uri)); })}>
            <Trash2 aria-hidden />
          </Button>
        </SettingsRow>
      ))}
      <SettingsRow label="Add Folder" controlWidth="auto" description={<Desc>Subfolders included. Files stay where they are.</Desc>}>
        <Button variant="secondary" size="sm" loading={busy === "add"} disabled={!!busy}
          onClick={() => void run("add", async () => { const n = await addFolder(); if (n !== null) toastInfo(addedText(n)); })}>
          <FolderPlus aria-hidden /> Choose Folder
        </Button>
      </SettingsRow>
      {folders.length > 0 && (
        <SettingsRow label="Rescan" controlWidth="auto" description={<Desc>Read new, changed and removed files.</Desc>}>
          <Button variant="secondary" size="sm" loading={busy === "scan"} disabled={!!busy} onClick={() => void run("scan", rescanAll)}><RefreshCw aria-hidden /> Rescan</Button>
        </SettingsRow>
      )}
      <SettingsRow label="Backup" controlWidth="auto" description={<Desc>Android keeps a backup with your phone's. A file holds playlists, Favorites, plays and tag edits; the music stays in its folders.</Desc>}>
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
                  toastInfo(r.unreadable.length ? `Restored. Pick these folders again to read them: ${r.unreadable.join(", ")}` : `Restored ${r.tracks} tracks`);
                }); });
            }} />
        </div>
      </SettingsRow>
      <SettingsRow label="Server" controlWidth="auto" description={<Desc>Effects, link import and sharing need an Ametone server.</Desc>}>
        <Button variant="secondary" size="sm" onClick={openConnect}><Server aria-hidden /> Connect to a Server</Button>
      </SettingsRow>
    </SettingsSection>
  );
}
