// Whose changes these are: the server and the account they wait for. Read from every /config answer and remembered, so
// it is known while the server is away and stays the same after signing out and in again.
import type { AppConfig } from "../config";
import { serverHome } from "../server";
import { adopt, recall, remember } from "./store";

export interface Who {
  /** The key the waiting changes are kept under. */
  key: string;
  /** The server takes packages of changes (POST /changes, feature "changes"). An older one gets them one by one. */
  packs: boolean;
  /** It also takes every other change of one's own in them (kind "request", feature "changes-all"). */
  all?: boolean;
}

const WHO = "#who";
let now: Who | null = null;

/** The server and account of a config, or null while it does not say (signed out, the library server not reached). */
function read(c: AppConfig): Who | null {
  const relay = c.library?.mode === "remote";
  const auth = relay ? c.owner_auth : c.auth;
  if (relay && !c.owner_version) return null;
  if (auth?.enabled && !auth.user) return null;
  const server = relay ? (c.owner_id ?? (c.library?.mode === "remote" ? c.library.server : "")) : (c.server_id ?? serverHome());
  const has = (f: string[] | null | undefined, name: string) => !!f?.includes(name);
  const both = (name: string) => has(c.features, name) && (!relay || has(c.owner_features, name));
  return { key: `id:${server}|${auth?.enabled ? auth.user!.id : ""}`, packs: both("changes"), all: both("changes-all") };
}

/** A /config answer from the server. Resolves whether it says whose the changes are. */
export async function noteConfig(c: AppConfig): Promise<boolean> {
  const next = read(c);
  if (!next) return false;
  const first = next.key !== now?.key;
  now = next;
  if (first) {
    await remember(WHO, JSON.stringify(next));
    const user = (x: AppConfig) => (x.library?.mode === "remote" ? x.owner_auth : x.auth)?.user?.id ?? "";
    await adopt(next.key, (text) => {
      const was = JSON.parse(text) as AppConfig;
      return user(was) === user(c) && (!was.server_id || !c.server_id || was.server_id === c.server_id);
    });
  }
  return true;
}

export async function who(): Promise<Who | null> {
  if (!now) {
    const v = await recall(WHO);
    if (v) now = JSON.parse(v.text) as Who;
  }
  return now;
}

/** The same for what cannot wait for an answer (a listen kept while the page closes): "" while not known, and on a page
 *  whose own server has the library (there is only that one). */
export const whoNow = () => (own ? "" : now?.key ?? "");
let own = false;
export const ownLibrary = (is: boolean) => void (own = is);

/** The server does not know packages after all (it was set back to an older version). */
export function noPacks() {
  if (now) now = { ...now, packs: false, all: false };
}
