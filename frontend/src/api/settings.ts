import { apiGet, apiPatch } from "./client";

interface SettingBase {
  key: string;
  source: "env" | "file" | "default";
  /** Set by an environment variable: shown read-only. */
  locked: boolean;
  env: string;
  unit: string;
  label: string;
  help: string;
}

export interface NumberSetting extends SettingBase {
  kind: "number";
  value: number;
  default: number;
  min: number;
  max: number;
}

/** A text setting; a secret one only says whether it is set (the value never leaves the backend). */
export type TextSetting = SettingBase & ({ kind: "text"; value: string } | { kind: "secret"; value: boolean });

/** One runtime setting (`settings.py`): env variable > Settings page > default. */
export type Setting = NumberSetting | TextSetting;

export const settingsKey = ["settings"] as const;
export const getSettings = () => apiGet<{ settings: Setting[] }>("/settings");
/** `null` resets a setting to its default. All or none; a refused change throws with the reason. */
export const patchSettings = (changes: Record<string, number | string | null>) => apiPatch<{ settings: Setting[] }>("/settings", changes);
