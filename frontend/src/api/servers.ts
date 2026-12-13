import { apiGet, apiPost, apiPut } from "./client";

/** One library server address (remote-library mode), in the order they are tried. */
export interface ServerEntry {
  url: string;
  /** Extra headers sent to this address: `value` is null for a secret one (never sent back), `set` says it is stored. */
  headers: { name: string; value: string | null; set: boolean }[];
  /** Headers set on the server itself (AMETONE_REMOTE_HEADERS_FILE): sent too, winning over these; not editable here. */
  fixed_headers?: string[];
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

/** What to store for one address: the full header list; a null value keeps the stored value of that name. */
export interface ServerInput {
  url: string;
  headers: { name: string; value: string | null }[];
}

export interface ServerCheck {
  ok: boolean;
  /** What answered (features/connect/says.ts); "different": another server than the one in use. */
  state?: string;
  ms: number | null;
  error: string | null;
}

export const serversKey = ["remote", "servers"] as const;
export const getServers = () => apiGet<ServerList>("/remote/servers");
export const putServers = (servers: ServerInput[]) => apiPut<ServerList>("/remote/servers", { servers });
export const checkServers = () => apiPost<ServerList>("/remote/check");
export const testServer = (s: ServerInput) => apiPost<ServerCheck>("/remote/test", s);
