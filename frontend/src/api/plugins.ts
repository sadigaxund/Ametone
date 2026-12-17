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
  /** A newer release than `version` (plugin_updates.py), with its notes; `can_update` when Update may install it. */
  latest?: string;
  notes_url?: string;
  can_update?: boolean;
  /** Its version is set in AMETONE_PLUGINS, so it is updated there. */
  fixed?: boolean;
  /** The check found no newer release. */
  up_to_date?: boolean;
}

export interface PluginsStatus {
  api: number;
  plugins: PluginInfo[];
  problems: { package: string; version: string; message: string }[];
  /** When the newest releases were last looked up (0: not yet); `check_off` when the server does not look. */
  checked_at: number;
  check_off: boolean;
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
export const updatePlugin = (pkg: string) => apiPost<PluginsStatus>("/plugins/update", { package: pkg });
export const patchPlugins = (body: { sources?: Record<string, boolean> }) =>
  apiPatch<PluginsStatus>("/plugins", body);
export const restartServer = () => apiPost<{ restarting: boolean }>("/plugins/restart");
