import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, SettingsRow } from "my-you-eye";
import { getSettings, patchSettings, settingsKey, type Setting } from "@/api";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";

const text = (s: Setting | undefined) => (s && s.kind === "text" ? s.value : "");

/**
 * The Youtify server's addresses and Cloudflare Access token (settings `remote_urls`, `remote_access_id`,
 * `remote_access_secret`). The backend tries the local network address first, then the internet one.
 */
export function ServerFields() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: settingsKey, queryFn: getSettings });
  const find = (k: string) => data?.settings.find((s) => s.key === k);
  const urls = find("remote_urls");
  const id = find("remote_access_id");
  const secret = find("remote_access_secret");
  const [saved, savedInternet] = text(urls).split(",").map((u) => u.trim());
  const [local, setLocal] = useState<string | null>(null);
  const [internet, setInternet] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return null;

  const locked = urls?.locked || id?.locked || secret?.locked;
  const hasSecret = secret?.kind === "secret" && secret.value;
  const dirty = [local, internet, clientId, newSecret].some((v) => v !== null);

  async function save() {
    const changes: Record<string, string> = {};
    if (local !== null || internet !== null) {
      const l = (local ?? saved ?? "").trim();
      const i = (internet ?? savedInternet ?? "").trim();
      changes.remote_urls = [l, i].filter(Boolean).join(",");
    }
    if (clientId !== null) changes.remote_access_id = clientId.trim();
    if (newSecret !== null) changes.remote_access_secret = newSecret.trim();
    setBusy(true);
    try {
      qc.setQueryData(settingsKey, await patchSettings(changes));
      setLocal(null);
      setInternet(null);
      setClientId(null);
      setNewSecret(null);
      toastInfo("Server settings saved", "Connecting…");
      // The backend probes the addresses in the background; pick up the new mode and status shortly after.
      setTimeout(() => {
        void useConfig.getState().load();
        void qc.invalidateQueries();
      }, 2500);
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const field = (label: string, value: string, set: (v: string) => void, placeholder: string, type = "text") => (
    <div className="w-full sm:w-72">
      <Input size="sm" type={type} aria-label={label} placeholder={placeholder} value={value} disabled={locked}
        onChange={(e) => set(e.target.value)} />
    </div>
  );

  return (
    <>
      <SettingsRow label="Local network address" description="Used when this computer is on the server's network.">
        {field("Local network address", local ?? saved ?? "", setLocal, "http://nas.lan:8000")}
      </SettingsRow>
      <SettingsRow label="Internet address" description="Used everywhere else, through Cloudflare.">
        {field("Internet address", internet ?? savedInternet ?? "", setInternet, "https://youtify.example.com")}
      </SettingsRow>
      <SettingsRow label="Access client ID" description="Cloudflare Access service token. Sent to the internet address only.">
        {field("Access client ID", clientId ?? text(id), setClientId, "Client ID")}
      </SettingsRow>
      <SettingsRow label="Access client secret" description={hasSecret ? "Set. Stored on this computer, never shown." : "Stored on this computer, never shown."}>
        {field("Access client secret", newSecret ?? "", setNewSecret, hasSecret ? "Enter a new secret to replace it" : "Secret", "password")}
      </SettingsRow>
      <SettingsRow label={locked ? "Set by environment variables" : "Connect"} description={locked ? "Change REMOTE_URLS and REMOTE_ACCESS_* instead." : undefined}>
        <Button variant="primary" loading={busy} disabled={locked || !dirty} onClick={() => void save()}>
          Save and connect
        </Button>
      </SettingsRow>
    </>
  );
}
