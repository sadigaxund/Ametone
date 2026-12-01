import { apiGet, apiPost, apiPut } from "./client";

/** One library server address (remote-library mode), in the order they are tried. */
export interface ServerEntry {
  url: string;
  access_id: string;
  /** A Cloudflare Access secret is stored for it (the secret itself is never sent back). */
  has_secret: boolean;
  in_use: boolean;
  /** Last check: answers as a library server (null: not checked yet). */
  ok: boolean | null;
  ms: number | null;
  error: string | null;
}

export interface ServerList {
  servers: ServerEntry[];
  /** REMOTE_URLS is set in the environment: read-only here. */
  locked: boolean;
}

/** What to store for one address. `access_secret`: undefined keeps the stored one, "" clears it. */
export interface ServerInput {
  url: string;
  access_id: string;
  access_secret?: string;
}

export interface ServerCheck {
  ok: boolean;
  ms: number | null;
  error: string | null;
}

export const serversKey = ["remote", "servers"] as const;
export const getServers = () => apiGet<ServerList>("/remote/servers");
export const putServers = (servers: ServerInput[]) => apiPut<ServerList>("/remote/servers", { servers });
export const checkServers = () => apiPost<ServerList>("/remote/check");
export const testServer = (s: ServerInput) => apiPost<ServerCheck>("/remote/test", s);
