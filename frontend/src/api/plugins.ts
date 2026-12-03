import { apiGet, apiPatch, apiPost } from "./client";

export interface PluginSource {
  id: string;
  name: string;
  enabled: boolean;
}

export interface PluginInfo {
  package: string;
  version: string;
  sources: PluginSource[];
  /** How it got here: AMETONE_PLUGINS ("env"), Add Plugin ("added"), or installed with the server itself ("server"). */
  managed: "env" | "added" | "server";
}

export interface PluginsStatus {
  api: number;
  plugins: PluginInfo[];
  problems: { package: string; version: string; message: string }[];
  update_on_start: boolean;
  job: { state: "idle" | "running" | "done" | "error"; message: string; at: number; package?: string };
  restart_needed: boolean;
  /** Installs that did not work, until dismissed (never added to the plugins to have). */
  failures?: { package: string; kind: "not_found" | "failed"; message: string; at: number }[];
  /** Adding, updating, removing and restarting are allowed for this client. */
  can_install: boolean;
}

export const pluginsKey = ["plugins"] as const;
export const getPlugins = () => apiGet<PluginsStatus>("/plugins");
export const addPlugin = (spec: string) => apiPost<PluginsStatus>("/plugins/add", { spec });
export const removePlugin = (pkg: string) => apiPost<PluginsStatus>("/plugins/remove", { package: pkg });
export const dismissPlugin = (pkg: string) => apiPost<PluginsStatus>("/plugins/dismiss", { package: pkg });
export const getPluginLog = (pkg: string) => apiGet<{ package: string; log: string }>(`/plugins/log?package=${encodeURIComponent(pkg)}`);
export const updatePlugins = () => apiPost<PluginsStatus>("/plugins/update");
export const patchPlugins = (body: { update_on_start?: boolean; sources?: Record<string, boolean> }) =>
  apiPatch<PluginsStatus>("/plugins", body);
export const restartServer = () => apiPost<{ restarting: boolean }>("/plugins/restart");
