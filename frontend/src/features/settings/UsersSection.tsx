import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, SegmentedControl, SettingsRow, SettingsSection } from "my-you-eye";
import { addUser, editUser, listUsers, removeUser, type AuthUser } from "@/api";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { Desc } from "./Desc";

const ROLES = [{ value: "member", label: "Member" }, { value: "admin", label: "Admin" }] as const satisfies readonly { value: AuthUser["role"]; label: string }[];
const KEY = ["auth-users"] as const;

/** Settings › Users (admins): everyone with an account, their role, a new password for them, removing; adding one. */
export function UsersSection({ meId }: { meId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: KEY, queryFn: listUsers });
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      if (done) toastInfo(done);
      await refresh();
    } catch (e) {
      toastError(e instanceof Error ? e.message : String(e));
    }
  };
  const resetPassword = async (u: AuthUser) => {
    const next = window.prompt(`A new password for ${u.name} (at least 8 characters). They are signed out everywhere.`);
    if (next) await run(() => editUser(u.id, { password: next }), `${u.name} has a new password.`);
  };

  return (
    <SettingsSection title="Users" description="People who can sign in to this server.">
      {(data?.users ?? []).map((u) => (
        <SettingsRow key={u.id} label={u.id === meId ? `${u.name} (You)` : u.name} controlWidth="auto" description={<Desc>{u.role === "admin" ? "Can change the server." : "Can listen, save and edit tracks."}</Desc>}>
          <span className="flex flex-wrap items-center gap-2">
            <SegmentedControl<AuthUser["role"]> size="sm" aria-label={`Role of ${u.name}`} options={ROLES} value={u.role} onValueChange={(role) => void run(() => editUser(u.id, { role }))} />
            {u.id !== meId && (
              <>
                <Button variant="secondary" size="sm" onClick={() => void resetPassword(u)}>New Password</Button>
                <Button
                  variant="secondary" size="sm"
                  onClick={() => void confirm({ title: `Remove ${u.name}?`, description: "Their account and sessions go; the library stays.", confirmLabel: "Remove" }).then(async (ok) => { if (ok) await run(() => removeUser(u.id)); })}
                >
                  Remove
                </Button>
              </>
            )}
          </span>
        </SettingsRow>
      ))}
      <SettingsRow label="Add Person" controlWidth="auto" description={<Desc>They sign in with this name and password, and can change the password.</Desc>}>
        <span className="flex flex-wrap items-center gap-2">
          <Input size="sm" className="w-32" aria-label="Name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input size="sm" type="password" className="w-36" aria-label="Password" placeholder="Password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <Button
            variant="primary" size="sm" disabled={!name.trim() || pw.length < 8}
            onClick={() => void run(async () => { await addUser(name.trim(), pw, "member"); setName(""); setPw(""); }, "Added.")}
          >
            Add
          </Button>
        </span>
      </SettingsRow>
    </SettingsSection>
  );
}
