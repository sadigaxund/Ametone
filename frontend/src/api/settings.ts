import { apiGet, apiPatch } from "./client";

/** One runtime setting (`settings.py`): env variable > Settings page > default. */
export interface Setting {
  key: string;
  value: number;
  source: "env" | "file" | "default";
  /** Set by an environment variable: shown read-only. */
  locked: boolean;
  env: string;
  default: number;
  min: number;
  max: number;
  unit: string;
  label: string;
  help: string;
}

export const settingsKey = ["settings"] as const;
export const getSettings = () => apiGet<{ settings: Setting[] }>("/settings");
/** `null` resets a setting to its default. All or none; a refused change throws with the reason. */
export const patchSettings = (changes: Record<string, number | null>) => apiPatch<{ settings: Setting[] }>("/settings", changes);
