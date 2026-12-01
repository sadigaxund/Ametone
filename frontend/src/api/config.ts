import { apiGet } from "./client";

export interface AppConfig {
  browser_download_mode: boolean;
  save_directory: string | null;
  /** Where the library lives: this server ("local"), another Youtify server ("remote"), or none (browser mode). */
  library?: { mode: "local" | "none" } | { mode: "remote"; server: string | null; online: boolean; addresses: string[] };
  /** The server makes Compact (Opus) copies, so `?q=compact` can be asked for. */
  compact?: boolean;
  /** This server's version; `owner_version` is the library owner's in remote mode (null while unreachable). */
  version?: string;
  owner_version?: string | null;
}

export const getConfig = () => apiGet<AppConfig>("/config");
