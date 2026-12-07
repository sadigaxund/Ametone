import type { ReactNode } from "react";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, FormField, Input, SettingsRow, SettingsSection } from "my-you-eye";
import { changePassword, endSession, listSessions, roleOf, setServerLink, setupAuth } from "@/api";
import { ROLE_HINT } from "@/app/roles";
import { signOutHere } from "@/app/AccountMenu";
import { PictureRow } from "./PictureRow";
import { confirm } from "@/app/confirm";
import { useConfig } from "@/app/configStore";
import { desktop } from "@/app/desktop";
import { isAppShell } from "@/app/SignIn";
import { toastError, toastInfo } from "@/app/toast";
import { Desc } from "./Desc";
import { PairRow } from "./PairRow";
import { STACK_NARROW } from "./wideControls";
import { UsersSection } from "./UsersSection";
import { InfoLabel } from "./InfoLabel";
import { DeviceNameRow } from "./DeviceNameRow";

const ago = (t: number) => {
  const d = Math.round((Date.now() / 1000 - t) / 86400);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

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
  const sessions = useQuery({ queryKey: ["auth-sessions"], queryFn: listSessions, enabled: !!auth?.user });
  if (!auth) return null;

  if (!auth.enabled)
    return (
      <SettingsSection title="Sign-In" description="Sign-in is off, so anyone who can reach this server can use it.">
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
              toastInfo("Sign-in is on", `Signed in as ${s.user.name}.`);
              await load();
            } catch (e) {
              toastError(e instanceof Error ? e.message : String(e));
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
      toastInfo("Password changed", "Other devices are signed out.");
      await qc.invalidateQueries({ queryKey: ["auth-sessions"] });
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <>
      <SettingsSection title="Account" description="On the server.">
        <SettingsRow label="Signed In As" controlWidth="auto" description={<Desc>{ROLE_HINT[roleOf(me.role)]}</Desc>}>
          <span className="flex items-center gap-3">
            <span className="text-sm font-medium">{me.name}</span>
            <Button variant="secondary" size="sm" onClick={() => void out()}>Sign Out</Button>
          </span>
        </SettingsRow>
        <PictureRow />
        <DeviceNameRow />
        <PairRow />
        <SettingsRow label={<InfoLabel info="Changing it signs out your other devices.">Change Password</InfoLabel>} controlWidth="auto" description={<Desc>At least 8 characters.</Desc>}>
          <span className={`flex flex-wrap items-center gap-2 ${STACK_NARROW}`}>
            <Input size="sm" type="password" className="w-36 @max-[40rem]/settings-row:w-full" aria-label="Current password" placeholder="Current password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
            <Input size="sm" type="password" className="w-36 @max-[40rem]/settings-row:w-full" aria-label="New password" placeholder="New password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <Button variant="secondary" size="sm" disabled={!cur || next.length < 8} onClick={() => void savePassword()}>Change</Button>
          </span>
        </SettingsRow>
        {(sessions.data?.sessions ?? []).map((s) => {
          const here = s.id === sessions.data?.current;
          return (
            <SettingsRow
              key={s.id}
              label={here ? "This Device" : s.kind === "app" ? "App" : "Browser"}
              controlWidth="auto"
              description={<Desc>{`${s.label || (s.kind === "app" ? "An app" : "A browser")}, used ${ago(s.last)}.`}</Desc>}
            >
              {!here && (
                <Button
                  variant="secondary" size="sm"
                  onClick={() =>
                    void confirm({ title: "Sign out this device?", confirmLabel: "Sign Out" }).then(async (ok) => {
                      if (!ok) return;
                      await endSession(s.id).catch(() => {});
                      await qc.invalidateQueries({ queryKey: ["auth-sessions"] });
                    })
                  }
                >
                  Sign Out
                </Button>
              )}
            </SettingsRow>
          );
        })}
      </SettingsSection>
      {me.role === "admin" && <UsersSection meId={me.id} />}
    </>
  );
}
