import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, LogOut, Monitor, Smartphone } from "lucide-react";
import { Button } from "my-you-eye";
import { endSession, listSessions, type SessionInfo } from "@/api";
import { confirm } from "@/app/confirm";

/** "now" inside five minutes, then today / yesterday / N days ago (`last` is in seconds). */
export const ago = (t: number) => {
  const secs = Date.now() / 1000 - t;
  if (secs < 300) return "now";
  const d = Math.round(secs / 86400);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

/** A browser's user-agent string as "Chrome on Linux" (sessions keep the raw string their sign-in sent). */
function browserName(ua: string): string | null {
  if (!/^Mozilla\/|AppleWebKit|Gecko\//.test(ua)) return null;
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux|X11/.test(ua) ? "Linux" : "";
  const name = os ? `${browser} on ${os}` : browser;
  return /Electron\//.test(ua) ? "Desktop App" : name;
}

const nameOf = (s: SessionInfo) => browserName(s.label) ?? (s.label || (s.kind === "app" ? "An app" : "A browser"));
const iconOf = (s: SessionInfo) => (/desktop/i.test(s.label) ? Monitor : s.kind === "app" ? Smartphone : Globe);

/**
 * Settings › Account, last block (SET-38, mock A; D2 2026-12-09): the devices signed in as a plain list, newest first,
 * each name on its own line with when (and "This device") under it, a sign-out icon on every line but this device's,
 * and Sign Out All Other Devices as a full-width button after the list. Not SettingsRows: no boxes or dividers, a hover tint per line.
 */
export function SignedInDevices() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["auth-sessions"], queryFn: listSessions });
  const current = q.data?.current;
  const list = [...(q.data?.sessions ?? [])].sort((a, b) => b.last - a.last);
  if (!list.length) return null;
  const others = list.filter((s) => s.id !== current);
  const refresh = () => qc.invalidateQueries({ queryKey: ["auth-sessions"] });
  const signOutOne = async (s: SessionInfo) => {
    if (!(await confirm({ title: "Sign out this device?", confirmLabel: "Sign Out" }))) return;
    await endSession(s.id).catch(() => {});
    await refresh();
  };
  const signOutAll = async () => {
    if (!(await confirm({ title: "Sign out every other device?", confirmLabel: "Sign Out All" }))) return;
    await Promise.all(others.map((s) => endSession(s.id).catch(() => {})));
    await refresh();
  };
  return (
    <div className="mt-2 flex flex-col gap-1 pt-3">
      <h3 className="text-sm font-medium">Signed-In Devices</h3>
      <p className="mb-1 text-xs text-muted">Most recent first.</p>
      {list.map((s) => {
        const here = s.id === current;
        const Icon = iconOf(s);
        return (
          <div key={s.id} className="flex min-h-11 min-w-0 items-center gap-3 rounded-ui px-2 hover:bg-surface-hover">
            <span className="flex size-[30px] shrink-0 items-center justify-center rounded-ui bg-secondary text-muted"><Icon className="size-4" aria-hidden /></span>
            {/* D2 (owner, 2026-12-09): the name has its own line; when and whether it is this device under it. */}
            <span className="flex min-w-0 flex-1 flex-col py-1">
              <span className="text-sm [overflow-wrap:anywhere]">{nameOf(s)}</span>
              <span className={`text-xs ${here ? "text-primary" : "text-muted"}`}>{here ? `This device · ${ago(s.last)}` : ago(s.last)}</span>
            </span>
            {here ? (
              <span className="size-8 shrink-0" aria-hidden />
            ) : (
              <button
                type="button"
                aria-label={`Sign out ${nameOf(s)}`}
                onClick={() => void signOutOne(s)}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-ui text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
              >
                <LogOut className="size-4" aria-hidden />
              </button>
            )}
          </div>
        );
      })}
      {others.length > 0 && (
        <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => void signOutAll()}>Sign Out All Other Devices</Button>
      )}
    </div>
  );
}
