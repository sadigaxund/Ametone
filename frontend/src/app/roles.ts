// The three roles' names and what each may do (docs/plan.md 20), shown in the account menu, Settings › Account and
// Settings › Users.
import type { Role } from "@/api";

export const ROLE_NAME: Record<Role, string> = { admin: "Admin", editor: "Editor", listener: "Listener" };

export const ROLE_HINT: Record<Role, string> = {
  admin: "Admin: changes the server, plugins and users.",
  editor: "Editor: imports, edits and deletes tracks.",
  listener: "Listener: plays, with their own playlists and links.",
};

/** What a role may do, without its name ("Imports, edits and deletes tracks."). */
export const roleDoes = (r: Role): string => {
  const t = ROLE_HINT[r].slice(ROLE_HINT[r].indexOf(": ") + 2);
  return t.charAt(0).toUpperCase() + t.slice(1);
};
