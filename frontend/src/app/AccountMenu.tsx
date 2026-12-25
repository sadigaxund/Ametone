import { LogOut, UserRound } from "lucide-react";
import { Avatar, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "my-you-eye";
import { apiPost, pictureUrl, roleOf, serverLink, setServerLink, signOut, type AppConfig } from "@/api";
import { ROLE_NAME } from "./roles";
import { useConfig } from "./configStore";
import { navigate } from "./router";

type User = { id: string; name: string; role: string; picture?: string };

/** Who is signed in: here, or, in an app that uses another server's library, with that server. */
function whoIsIn(c: AppConfig | null): User | null {
  if (c?.auth?.enabled) return c.auth.user;
  return c?.library?.mode === "remote" && c.owner_auth?.enabled ? c.owner_auth.user : null;
}

/** Sign out where the account is. */
async function signOutThere() {
  if (useConfig.getState().config?.auth?.enabled) return signOutHere();
  await apiPost("/remote/signout").catch(() => {});
  await useConfig.getState().load();
}

/** Sign this device out: the session (cookie or app token) ends, then the page asks the server again. */
export async function signOutHere() {
  await signOut().catch(() => {});
  if (serverLink().token) setServerLink({ token: "", mediaKey: "" });
  await useConfig.getState().load();
}

/** Settings › Account (the sign-in row in Library, where the account is another server's), scrolled into view. */
export function openAccount() {
  navigate("settings");
  setTimeout(() => (document.getElementById("settings-account") ?? document.getElementById("settings-library"))?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
}

/** The signed-in account's picture: its photo, or its initial. */
export function AccountAvatar({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const me = useConfig((s) => whoIsIn(s.config));
  if (!me) return null;
  return <Avatar size={size} src={me.picture ? pictureUrl(me.id, me.picture) : undefined} alt="" fallback={me.name.slice(0, 1).toUpperCase()} />;
}

/** With sign-in on, the header ends with a divider and your picture; its menu has your name, role, Account and Sign Out. */
export function AccountMenu() {
  const me = useConfig((s) => whoIsIn(s.config));
  if (!me) return null;
  return (
    <>
      <span aria-hidden className="h-6 w-px shrink-0 bg-border group-data-[fit=full]/bar:hidden" />
      <DropdownMenu>
        <Tooltip content={me.name}>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={`Account: ${me.name}`} className="shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ring">
              <AccountAvatar />
            </button>
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent align="end">
          <div className="flex flex-col px-2 py-1.5">
            <span className="text-sm font-semibold">{me.name}</span>
            <span className="text-xs text-muted">{ROLE_NAME[roleOf(me.role)]}</span>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={openAccount}><UserRound aria-hidden /> Account</DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={() => void signOutThere()}><LogOut aria-hidden /> Sign Out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
