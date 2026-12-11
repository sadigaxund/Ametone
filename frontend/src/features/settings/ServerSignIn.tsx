import { useState } from "react";
import { Button, Input, SettingsRow } from "my-you-eye";
import { apiPost } from "@/api";
import { useConfig } from "@/app/configStore";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid } from "@/app/toastFail";
import { Desc } from "./Desc";
import { InfoLabel } from "./InfoLabel";

/**
 * The library server has sign-in on (remote.py): sign this app in to it once (a year-long app session, kept by this
 * computer's Ametone), or sign out. Shown only when that server asks for it.
 */
export function ServerSignIn() {
  const ownerAuth = useConfig((s) => s.config?.owner_auth);
  const load = useConfig((s) => s.load);
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  if (!ownerAuth?.enabled) return null;
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      // toast-passthrough: `done` is a fixed sentence given by the caller
      toastInfo(done);
      setPw("");
      await load();
    } catch (e) {
      // toast-passthrough: the owner server says "Wrong username or password."
      toastError(serverSaid(e, "Sign-in did not work"));
    } finally {
      setBusy(false);
    }
  };
  if (ownerAuth.user)
    return (
      <SettingsRow label="Signed In to the Server" controlWidth="auto" description={<Desc>{`As ${ownerAuth.user.name}.`}</Desc>}>
        <Button variant="secondary" size="sm" loading={busy} onClick={() => void run(() => apiPost("/remote/signout"), "Signed out of the server")}>Sign Out</Button>
      </SettingsRow>
    );
  return (
    <SettingsRow label={<InfoLabel info="Sign in once and this computer keeps the session.">Sign In to the Server</InfoLabel>} controlWidth="auto" description={<Desc>The library server has sign-in on.</Desc>}>
      <span className="flex flex-wrap items-center gap-2">
        <Input size="sm" className="w-32" aria-label="Username" placeholder="Username" autoCapitalize="none" autoComplete="username" value={name} onChange={(e) => setName(e.target.value)} />
        <Input size="sm" type="password" className="w-36" aria-label="Password" placeholder="Password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Button variant="primary" size="sm" loading={busy} disabled={!name.trim() || !pw} onClick={() => void run(() => apiPost("/remote/signin", { name: name.trim(), password: pw }), "Signed in to the server")}>Sign In</Button>
      </span>
    </SettingsRow>
  );
}
