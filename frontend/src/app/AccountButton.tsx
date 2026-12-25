import { Avatar, Tooltip } from "my-you-eye";
import { pictureUrl, serverLink, setServerLink, signOut, type AppConfig } from "@/api";
import { useConfig } from "./configStore";
import { navigate } from "./router";

type User = { id: string; name: string; role: string; picture?: string };

/** Who is signed in: here, or, in an app that uses another server's library, with that server. */
function whoIsIn(c: AppConfig | null): User | null {
  if (c?.auth?.enabled) return c.auth.user;
  return c?.library?.mode === "remote" && c.owner_auth?.enabled ? c.owner_auth.user : null;
}

/** Sign this device out: the session (cookie or app token) ends, then the page asks the server again. */
export async function signOutHere() {
  await signOut().catch(() => {});
  if (serverLink().token) setServerLink({ token: "", mediaKey: "" });
  await useConfig.getState().load();
}

/** Settings › Account (the sign-in row in Library, where the account is another server's), scrolled into view. */
function openAccount() {
  navigate("settings");
  setTimeout(() => {
    const here = useConfig.getState().config?.auth?.enabled;
    document.getElementById(here ? "settings-account" : "server-sign-out")?.scrollIntoView({ behavior: "smooth", block: here ? "start" : "center" });
  }, 250);
}

/** The signed-in account's picture: its photo, or its initial. */
export function AccountAvatar({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const me = useConfig((s) => whoIsIn(s.config));
  if (!me) return null;
  return <Avatar size={size} src={me.picture ? pictureUrl(me.id, me.picture) : undefined} alt="" fallback={me.name.slice(0, 1).toUpperCase()} />;
}

/** With sign-in on, the header ends with a divider and your picture: a press opens Settings › Account. */
export function AccountButton() {
  const me = useConfig((s) => whoIsIn(s.config));
  if (!me) return null;
  return (
    <>
      <span aria-hidden className="h-6 w-px shrink-0 bg-border group-data-[fit=full]/bar:hidden" />
      <Tooltip content={me.name}>
        <button type="button" aria-label={`Account: ${me.name}`} onClick={openAccount} className="shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ring">
          <AccountAvatar />
        </button>
      </Tooltip>
    </>
  );
}
