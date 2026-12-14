import type { ReactNode } from "react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, Button, FormField, Input, SettingsRow, SettingsSection } from "my-you-eye";
import { changePassword, roleOf, setServerLink, setupAuth } from "@/api";
import { ROLE_NAME, roleDoes } from "@/app/roles";
import { signOutHere } from "@/app/AccountMenu";
import { PictureButton } from "./PictureButton";
import { useConfig } from "@/app/configStore";
import { desktop } from "@/app/desktop";
import { isAppShell } from "@/app/SignIn";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid } from "@/app/toastFail";
import { Desc } from "./Desc";
import { PairRow } from "./PairRow";
import { UsersSection } from "./UsersSection";
import { InfoLabel, InfoTip } from "./InfoLabel";
import { DeviceNameRow } from "./DeviceNameRow";
import { SignedInDevices } from "./SignedInDevices";

/**
 * Name, password and confirmation; `onSubmit` gets the name and password. Used to set up sign-in. Nothing appears
 * under the fields (owner, 2026-12-06): the name's rule is its placeholder, and a repeat that differs shows on the
 * button itself (and on the field's state), so the form never changes height.
 */
function NewAccountForm({ heading, submitLabel, onSubmit }: { heading?: ReactNode; submitLabel: string; onSubmit: (name: string, pw: string, code: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const mismatch = pw2 !== "" && pw !== pw2;
  return (
    <form
      className="grid max-w-md gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (mismatch) return;
        setBusy(true);
        void onSubmit(name.trim(), pw, code.trim()).finally(() => setBusy(false));
      }}
    >
      {heading && <span className="text-sm font-medium">{heading}</span>}
      {/* The one-time code the server prints in its log at the start (auth.py); the desktop app's own server needs none. */}
      {!desktop && (
        <FormField label="Setup Code">
          <Input autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="From the server's log" value={code} onChange={(e) => setCode(e.target.value)} required />
        </FormField>
      )}
      <FormField label="Username"><Input autoComplete="username" autoCapitalize="none" placeholder="Letters, digits, . _ -" pattern="[A-Za-z0-9._\-]+" value={name} onChange={(e) => setName(e.target.value)} required /></FormField>
      <FormField label="Password"><Input type="password" autoComplete="new-password" placeholder="At least 8 characters" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required /></FormField>
      <FormField label="Repeat Password">
        <Input type="password" autoComplete="new-password" aria-invalid={mismatch || undefined} value={pw2} onChange={(e) => setPw2(e.target.value)} required />
      </FormField>
      <Button type="submit" variant="primary" loading={busy} disabled={mismatch} className="sm:justify-self-start">{mismatch ? "Passwords Differ" : submitLabel}</Button>
    </form>
  );
}

/**
 * Settings › Account (auth.py): set up sign-in (the first admin) while it is off; once on, who is signed in, the
 * password, the devices signed in, and signing out. Admins also get Users.
 */
export function AccountSection() {
  const qc = useQueryClient();
  const auth = useConfig((s) => s.config?.auth);
  const load = useConfig((s) => s.load);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  if (!auth) return null;

  if (!auth.enabled)
    return (
      <SettingsSection align="center" title="Sign-In" description="Sign-in is off, so anyone who can reach this server can use it.">
        <NewAccountForm
          // The (i) on the form's own heading, where it is seen (SettingsSection's title takes text only).
          heading={
            <InfoLabel info="The first account you create turns sign-in on and is an admin: it changes the server, adds people and plugins. From then on every device signs in. The setup code is printed in the server's log each time it starts (docker logs, or the terminal running it).">
              Create the Admin Account
            </InfoLabel>
          }
          submitLabel="Turn On Sign-In"
          onSubmit={async (name, pw, code) => {
            try {
              const s = await setupAuth(name, pw, isAppShell(), code);
              if (isAppShell()) setServerLink({ token: s.token, mediaKey: s.media_key });
              toastInfo("Sign-in is on, you are signed in as the admin");
              await load();
            } catch (e) {
              // toast-passthrough: the server says what to fix in a name, password or code
              toastError(serverSaid(e, "Could not turn sign-in on"));
            }
          }}
        />
      </SettingsSection>
    );

  const me = auth.user;
  if (!me) return null;
  const out = signOutHere;
  const savePassword = async () => {
    try {
      const s = await changePassword(cur, next, isAppShell());
      if (isAppShell()) setServerLink({ token: s.token, mediaKey: s.media_key });
      setCur("");
      setNext("");
      toastInfo("Password changed, other devices are signed out");
      await qc.invalidateQueries({ queryKey: ["auth-sessions"] });
    } catch (e) {
      // toast-passthrough: the server says what to fix in a password
      toastError(serverSaid(e, "Could not change the password"));
    }
  };
  return (
    <>
      <SettingsSection align="center" title="Account" description="On the server.">
        {/* S1 (owner, 2026-12-09): you as the row: your picture (its pencil changes it; the Picture row merged in), name
            and role badge (tapping it says what the role may do), Sign Out on the right. One line on phones too. */}
        <div className="flex min-w-0 items-center gap-3 py-3">
          <PictureButton />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium">{me.name}</span>
              <InfoTip info={roleDoes(roleOf(me.role))}><Badge variant="neutral" tone="soft">{ROLE_NAME[roleOf(me.role)]}</Badge></InfoTip>
            </span>
            <span className="text-xs text-muted">Signed in on this device</span>
          </span>
          <Button variant="secondary" size="sm" onClick={() => void out()}>Sign Out</Button>
        </div>
        <DeviceNameRow />
        <PairRow />
        <SettingsRow label={<InfoLabel info="Changing it signs out your other devices.">Change Password</InfoLabel>} controlWidth="auto" description={<Desc>At least 8 characters.</Desc>}>
          <span className="flex flex-wrap items-center gap-2 @max-[36rem]/settings-row:grid @max-[36rem]/settings-row:grid-cols-1">
            <Input size="sm" type="password" className="w-36 @max-[36rem]/settings-row:w-full" aria-label="Current password" placeholder="Current password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
            <Input size="sm" type="password" className="w-36 @max-[36rem]/settings-row:w-full" aria-label="New password" placeholder="New password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <Button variant="secondary" size="sm" disabled={!cur || next.length < 8} onClick={() => void savePassword()}>Change</Button>
          </span>
        </SettingsRow>
        <SignedInDevices />
      </SettingsSection>
      {me.role === "admin" && <div className="mt-6"><UsersSection meId={me.id} /></div>}
    </>
  );
}
