import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EllipsisVertical, KeyRound, Trash2 } from "lucide-react";
import { Avatar, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Input, SettingsRow, SettingsSection } from "my-you-eye";
import { addUser, editUser, listUsers, pictureUrl, removeUser, roleOf, type AuthUser, type Role } from "@/api";
import { ROLE_NAME, roleDoes } from "@/app/roles";
import { OptionSelect } from "@/features/download/effects/OptionSelect";
import { useConfig } from "@/app/configStore";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { serverSaid } from "@/app/toastFail";
import { useMediaQuery } from "@/util/useMediaQuery";
import { Desc } from "./Desc";

const ROLES = (["listener", "editor", "admin"] as const).map((r) => ({ value: r, label: ROLE_NAME[r], hint: roleDoes(r) }));
const KEY = ["auth-users"] as const;

/** Settings › Users (admins): everyone with an account, their role, a new password for them, removing; adding one. */
/** One column grid for every row, so roles, inputs and buttons line up from row to row; on a phone (layout A's width) they wrap. */
const PHONE_WRAP = "@max-[36rem]/settings-row:flex @max-[36rem]/settings-row:flex-wrap @max-[36rem]/settings-row:justify-start";
const GRID = `grid grid-cols-[10.5rem_8.5rem_5.5rem] items-center gap-2 ${PHONE_WRAP}`;
/** Adding: username, password, role, Add (the role starts on Listener, on a server without a library on Editor). */
const ADD_GRID = `grid grid-cols-[8.5rem_8.5rem_7.5rem_4.5rem] items-center gap-2 ${PHONE_WRAP}`;

export function UsersSection({ meId }: { meId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: KEY, queryFn: listUsers });
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  // Without a library there is nothing to listen to and Import is all there is, which a Listener may not use (SET-50).
  const first: Role = useConfig((s) => !!s.config?.browser_download_mode || !!s.config?.processing) ? "editor" : "listener";
  const [role, setRole] = useState<Role>(first);
  const phone = useMediaQuery("(max-width: 40rem)");
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      // toast-passthrough: `done` is a fixed sentence given by the caller
      if (done) toastInfo(done);
      await refresh();
    } catch (e) {
      // toast-passthrough: the server says what is wrong with the name, password or role
      toastError(serverSaid(e, "That did not work"));
    }
  };
  const resetPassword = async (u: AuthUser) => {
    const next = window.prompt(`A new password for ${u.name} (at least 8 characters). They are signed out everywhere.`);
    if (next) await run(() => editUser(u.id, { password: next }), "Password changed, they are signed out everywhere");
  };

  return (
    <SettingsSection align="center" title="Users" description="People who can sign in to this server.">
      {(data?.users ?? []).map((u) => {
        const you = u.id === meId;
        const remove = () => void confirm({ title: `Remove ${u.name}?`, description: "Their account and sessions go. The library stays.", confirmLabel: "Remove" }).then(async (ok) => { if (ok) await run(() => removeUser(u.id)); });
        const setRole = (r: string) => void run(() => editUser(u.id, { role: r as Role }));
        // Each person's picture before the name, as in the header (owner 2026-12-11); no role line under it, the role
        // menu says what each role does.
        const who = (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Avatar size="sm" src={u.picture ? pictureUrl(u.id, u.picture) : undefined} alt="" fallback={u.name.slice(0, 1).toUpperCase()} />
            <span className="min-w-0 break-words">{you ? `${u.name} (You)` : u.name}</span>
          </span>
        );
        // A phone: one line per person, the rest behind ⋮, like the plugins (mock B, owner 2026-12-12).
        if (phone)
          return (
            <div key={u.id} className="flex min-w-0 items-center gap-2 py-3 text-sm font-medium">
              {who}
              <OptionSelect className="w-30 shrink-0" label={`Role of ${u.name}`} options={ROLES} value={roleOf(u.role)} disabled={you} onChange={setRole} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={`${u.name}: actions`} disabled={you}><EllipsisVertical aria-hidden /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void resetPassword(u)}><KeyRound aria-hidden /> New Password</DropdownMenuItem>
                  <DropdownMenuItem destructive onSelect={remove}><Trash2 aria-hidden /> Remove</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        return (
          <SettingsRow key={u.id} controlWidth="auto" label={who}>
            <span className={GRID}>
              <OptionSelect className="w-full" label={`Role of ${u.name}`} options={ROLES} value={roleOf(u.role)} disabled={you} onChange={setRole} />
              {/* Always there, greyed out on your own row (your password is in Account), so rows never change shape (owner 2026-12-10). */}
              <Button variant="secondary" size="sm" className="w-full" disabled={you} onClick={() => void resetPassword(u)}>New Password</Button>
              <Button variant="secondary" size="sm" className="w-full" disabled={you} onClick={remove}>Remove</Button>
            </span>
          </SettingsRow>
        );
      })}
      <SettingsRow label="Add User" controlWidth="auto" description={<Desc>They can change the password later.</Desc>}>
        <span className={ADD_GRID}>
          <Input size="sm" className="w-full" aria-label="Username" placeholder="Username" autoCapitalize="none" value={name} onChange={(e) => setName(e.target.value)} />
          <Input size="sm" type="password" className="w-full" aria-label="Password" placeholder="Password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <OptionSelect className="w-full" label="Role" options={ROLES} value={role} onChange={(r) => setRole(r as Role)} />
          <Button
            variant="primary" size="sm" className="w-full" disabled={!name.trim() || pw.length < 8}
            onClick={() => void run(async () => { await addUser(name.trim(), pw, role); setName(""); setPw(""); setRole(first); }, "Account added")}
          >
            Add
          </Button>
        </span>
      </SettingsRow>
    </SettingsSection>
  );
}
