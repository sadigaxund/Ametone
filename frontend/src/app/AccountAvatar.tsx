import { Avatar } from "my-you-eye";
import { pictureUrl, serverLink, setServerLink, signOut, type AppConfig } from "@/api";
import { useConfig } from "./configStore";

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

/** The signed-in account's picture: its photo, or its initial. */
export function AccountAvatar({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const me = useConfig((s) => whoIsIn(s.config));
  if (!me) return null;
  return <Avatar size={size} src={me.picture ? pictureUrl(me.id, me.picture) : undefined} alt="" fallback={me.name.slice(0, 1).toUpperCase()} />;
}
