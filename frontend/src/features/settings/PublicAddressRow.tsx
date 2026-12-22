import { useState } from "react";
import { addressNote, resolveAddress } from "@/util/address";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, SettingsRow } from "my-you-eye";
import { getSettings, patchSettings, settingsKey } from "@/api";
import { isPhoneLibrary } from "@/api/server";
import { useConfig, useIsServerAdmin, useRemoteLibrary, useServerSaveMode } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid } from "@/app/toastFail";
import { Desc } from "./Desc";

/** Settings › Library › Public Address: the base of every share link. For an admin, on the server that has the library. */
export function PublicAddressRow() {
  const admin = useIsServerAdmin();
  const remote = useRemoteLibrary();
  const library = useServerSaveMode();
  return admin && library && !remote && !isPhoneLibrary() ? <Row /> : null;
}

function Row() {
  const qc = useQueryClient();
  const reload = useConfig((s) => s.load);
  const { data } = useQuery({ queryKey: settingsKey, queryFn: getSettings });
  const s = data?.settings.find((x) => x.key === "public_url");
  const saved = s && s.kind === "text" ? s.value : "";
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s) return null;
  const value = draft ?? saved;
  const save = async () => {
    const v = resolveAddress(value);
    if (v && /\s/.test(v)) return toastError("An address has no spaces");
    setBusy(true);
    try {
      qc.setQueryData(settingsKey, await patchSettings({ public_url: v || null }));
      setDraft(null);
      await reload();
      toastInfo(v ? "Share links use your address" : "Share links use this server's own address");
    } catch (e) {
      // toast-passthrough: the server says what is wrong with the address
      toastError(serverSaid(e, "Could not save the address"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SettingsRow label="Public Address" controlWidth="lg" description={<Desc>{s.locked ? `Set by ${s.env} on the server.` : (draft !== null && addressNote(value)) || "Every share link uses it."}</Desc>}>
      <span className="flex w-full items-center gap-2">
        <Input size="sm" className="min-w-0 flex-1" aria-label="Public address" placeholder="e.g. music.example.com" disabled={s.locked} value={value} onChange={(e) => setDraft(e.target.value)} />
        <Button size="sm" variant="secondary" loading={busy} disabled={s.locked || draft === null || draft === saved} onClick={() => void save()}>Save</Button>
      </span>
    </SettingsRow>
  );
}
