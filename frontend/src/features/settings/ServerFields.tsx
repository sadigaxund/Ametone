import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, SettingsRow, SortableHandle, SortableList, StatusDot } from "my-you-eye";
import { Plus, X } from "lucide-react";
import { getSettings, patchSettings, settingsKey, type Setting } from "@/api";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";

const text = (s: Setting | undefined) => (s && s.kind === "text" ? s.value : "");
const split = (v: string) => v.split(",").map((u) => u.trim()).filter(Boolean);
interface Addr {
  id: number;
  url: string;
}
let seq = 0; // keys for the address rows
const mk = (url: string): Addr => ({ id: seq++, url });

/**
 * The Youtify server's addresses, tried from the top (setting `remote_urls`), and its Cloudflare Access token
 * (`remote_access_id`, `remote_access_secret`, sent to every address). `active`: the address in use.
 */
export function ServerFields({ active }: { active: string | null }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: settingsKey, queryFn: getSettings });
  const find = (k: string) => data?.settings.find((s) => s.key === k);
  const urls = find("remote_urls");
  const id = find("remote_access_id");
  const secret = find("remote_access_secret");
  const [addrs, setAddrs] = useState<Addr[] | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const savedText = text(urls);
  // The draft starts as the saved list (one empty field when nothing is saved yet); ids stay stable per saved value.
  const saved = useMemo(() => (split(savedText).length ? split(savedText) : [""]).map(mk), [savedText]);
  if (!data) return null;
  const list = addrs ?? saved;
  const edit = (next: Addr[]) => setAddrs(next);
  const locked = urls?.locked || id?.locked || secret?.locked;
  const hasSecret = secret?.kind === "secret" && secret.value;
  const dirty = addrs !== null || clientId !== null || newSecret !== null;

  async function save() {
    const changes: Record<string, string> = {};
    if (addrs !== null) changes.remote_urls = addrs.map((a) => a.url.trim().replace(/\/+$/, "")).filter(Boolean).join(",");
    if (clientId !== null) changes.remote_access_id = clientId.trim();
    if (newSecret !== null) changes.remote_access_secret = newSecret.trim();
    setBusy(true);
    try {
      qc.setQueryData(settingsKey, await patchSettings(changes));
      setAddrs(null);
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

  const inUse = (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
      <StatusDot size="sm" variant="success" />
      in use
    </span>
  );

  return (
    <>
      <SettingsRow label="Server addresses" description="Tried from the top. The first that answers is used. Local network addresses answer fastest.">
        <div className="flex w-full min-w-0 flex-col gap-2">
          <SortableList
            className="gap-2"
            label="Server addresses"
            items={list}
            getKey={(a) => String(a.id)}
            getLabel={(a) => a.url || "Empty address"}
            disabled={locked}
            onReorder={(from, to) => {
              const next = [...list];
              const [moved] = next.splice(from, 1);
              next.splice(to, 0, moved!);
              edit(next);
            }}
            renderItem={(a, state) => (
              <div className="relative min-w-0">
                {/* The handle hangs left of the column, so the fields line up with the other fields on both edges. */}
                <span className="absolute right-full top-1/2 mr-1 -translate-y-1/2">
                  <SortableHandle handleProps={state.handleProps} />
                </span>
                <div className="min-w-0">
                  <Input
                    size="sm"
                    aria-label={`Address ${state.index + 1}`}
                    placeholder={state.index === 0 ? "http://nas.lan:8000" : "https://youtify.example.com"}
                    value={a.url}
                    disabled={locked}
                    trailing={
                      <span className="flex items-center gap-1">
                        {active && a.url.replace(/\/+$/, "") === active && inUse}
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove address ${state.index + 1}`} disabled={locked}
                          onClick={() => edit(list.filter((x) => x.id !== a.id))}>
                          <X aria-hidden />
                        </Button>
                      </span>
                    }
                    onChange={(e) => edit(list.map((x) => (x.id === a.id ? { ...x, url: e.target.value } : x)))}
                  />
                </div>
              </div>
            )}
          />
          {/* The list's last row: same height and edges as the fields. */}
          <div className="flex min-w-0">
            <button type="button" disabled={locked} onClick={() => edit([...list, mk("")])}
              className="focus-ring flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-ui border border-dashed border-border text-xs text-muted transition-colors hover:bg-secondary hover:text-fg disabled:opacity-50">
              <Plus aria-hidden className="size-3.5" />
              Add address
            </button>
          </div>
        </div>
      </SettingsRow>
      <SettingsRow label="Access client ID" description="Cloudflare Access service token. Sent with every request to the server.">
        <div className="w-full">
          <Input size="sm" aria-label="Access client ID" placeholder="Client ID" value={clientId ?? text(id)} disabled={locked}
            onChange={(e) => setClientId(e.target.value)} />
        </div>
      </SettingsRow>
      <SettingsRow label="Access client secret" description={hasSecret ? "Set. Stored on this computer, never shown." : "Stored on this computer, never shown."}>
        <div className="w-full">
          <Input size="sm" type="password" aria-label="Access client secret" disabled={locked} value={newSecret ?? ""}
            placeholder={hasSecret ? "Enter a new secret to replace it" : "Secret"} onChange={(e) => setNewSecret(e.target.value)} />
        </div>
      </SettingsRow>
      <SettingsRow label={locked ? "Set by environment variables" : "Connect"} description={locked ? "Change REMOTE_URLS and REMOTE_ACCESS_* instead." : undefined}>
        <Button variant="primary" loading={busy} disabled={locked || !dirty} onClick={() => void save()}>
          Save and connect
        </Button>
      </SettingsRow>
    </>
  );
}
