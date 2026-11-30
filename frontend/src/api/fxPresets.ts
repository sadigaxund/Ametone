// The user's saved effect presets (GET|PUT /fx-presets): EQ profiles and Looks. One document, replaced whole.
import { apiGet, apiPut } from "./client";

export interface SavedEqProfile {
  name: string;
  /** Gain per band in dB (Low, Low-mid, Mid, Presence, High). */
  bands: number[];
  sub: number;
  air: number;
}

export interface SavedLook {
  name: string;
  /** Effect values by store key (only what differs from the defaults). */
  values: Record<string, string | number | boolean | null>;
}

export interface FxPresetsDoc {
  eq: SavedEqProfile[];
  looks: SavedLook[];
  /** Order of the Looks row by name (yours and built-ins); names not listed follow in their own order. */
  looks_order: string[];
  /** Built-in Looks the user hid. */
  looks_hidden: string[];
}

export const getFxPresets = () => apiGet<FxPresetsDoc>("/fx-presets");
export const putFxPresets = (doc: FxPresetsDoc) => apiPut<FxPresetsDoc>("/fx-presets", doc);
