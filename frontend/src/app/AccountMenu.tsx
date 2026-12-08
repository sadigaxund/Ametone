import { keepTooltipShut } from "@/app/keepTooltipShut";
import { LogOut, UserRound } from "lucide-react";
import { Avatar, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "my-you-eye";
import { pictureUrl, roleOf, serverLink, setServerLink, signOut } from "@/api";
import { ROLE_NAME } from "./roles";
import { useConfig } from "./configStore";
import { navigate } from "./router";

/** Sign this device out: the session (cookie or app token) ends, then the page asks the server again. */
export async function signOutHere() {
  await signOut().catch(() => {});
  if (serverLink().token) setServerLink({ token: "", mediaKey: "" });
  await useConfig.getState().load();
}

/** Settings › Account, scrolled into view. */
export function openAccount() {
  navigate("settings");
  setTimeout(() => document.getElementById("settings-account")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
}

/** The signed-in account's picture: its photo, or its initial. */
export function AccountAvatar({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const me = useConfig((s) => s.config?.auth?.user);
  if (!me) return null;
  return <Avatar size={size} src={me.picture ? pictureUrl(me.id, me.picture) : undefined} alt="" fallback={me.name.slice(0, 1).toUpperCase()} />;
}

/**
 * N1 (phase 6): with sign-in on, the header ends with a divider and your picture; its menu shows your name and role,
 * Account and Sign Out. Without sign-in nothing shows.
 */
export function AccountMenu() {
  const me = useConfig((s) => (s.config?.auth?.enabled ? s.config.auth.user : null));
  if (!me) return null;
  return (
    <>
      <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
      <DropdownMenu>
        <Tooltip content={me.name}>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={`Account: ${me.name}`} className="shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ring">
              <AccountAvatar />
            </button>
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent onCloseAutoFocus={keepTooltipShut} align="end">
          <div className="flex flex-col px-2 py-1.5">
            <span className="text-sm font-semibold">{me.name}</span>
            <span className="text-xs text-muted">{ROLE_NAME[roleOf(me.role)]}</span>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={openAccount}><UserRound aria-hidden /> Account</DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={() => void signOutHere()}><LogOut aria-hidden /> Sign Out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
