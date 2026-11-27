import { apiGet } from "./client";

export interface AppConfig {
  browser_download_mode: boolean;
  save_directory: string | null;
  turbo_default: boolean;
}

export const getConfig = () => apiGet<AppConfig>("/config");
