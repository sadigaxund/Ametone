import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderPlus, RefreshCw, Server, Trash2 } from "lucide-react";
import { Button, SettingsRow, SettingsSection, Switch } from "my-you-eye";
import { isPhoneLibrary, serverLink } from "@/api/server";
import { phoneDoc, type PhoneFolder } from "@/api/local/db";
import { addFolder, removeFolder, rescanAll } from "@/api/local/library";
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
 * stay where they are, or are copied into the app), Rescan, and Connect to a Server. With a server: the way back.
 */
export function PhoneLibrarySection() {
  const refresh = useRefresh();
  const [copy, setCopy] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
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
            Use Phone Library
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
        <span className="flex flex-wrap items-center justify-end gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch size="sm" checked={copy} onCheckedChange={setCopy} aria-label="Copy into the app" /> Copy into the app
          </label>
          <Button variant="secondary" size="sm" loading={busy === "add"} disabled={!!busy}
            onClick={() => void run("add", async () => { const n = await addFolder(copy); if (n !== null) toastInfo(`Added ${n} track${n === 1 ? "" : "s"}`); })}>
            <FolderPlus aria-hidden /> Choose Folder
          </Button>
        </span>
      </SettingsRow>
      {folders.length > 0 && (
        <SettingsRow label="Rescan" controlWidth="auto" description={<Desc>Read new, changed and removed files.</Desc>}>
          <Button variant="secondary" size="sm" loading={busy === "scan"} disabled={!!busy} onClick={() => void run("scan", rescanAll)}><RefreshCw aria-hidden /> Rescan</Button>
        </SettingsRow>
      )}
      <SettingsRow label="Server" controlWidth="auto" description={<Desc>Effects, link import and sharing need an Ametone server.</Desc>}>
        <Button variant="secondary" size="sm" onClick={openConnect}><Server aria-hidden /> Connect to a Server</Button>
      </SettingsRow>
    </SettingsSection>
  );
}
