import { apiGet } from "./client";

export interface AppConfig {
  browser_download_mode: boolean;
  save_directory: string | null;
  /** Where the library lives: this server ("local"), another Youtify server ("remote"), or none (browser mode). */
  library?: { mode: "local" | "none" } | { mode: "remote"; server: string | null; online: boolean; addresses: string[] };
}

export const getConfig = () => apiGet<AppConfig>("/config");
