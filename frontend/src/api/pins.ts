import { apiGet, apiPut } from "./client";

/** A Browse group pinned to the Library sidebar. */
export interface Pin {
  field: string;
  value: string;
}

export const pinsKey = ["pins"] as const;
export const getPins = () => apiGet<{ items: Pin[] }>("/pins");
export const putPins = (items: Pin[]) => apiPut<{ items: Pin[] }>("/pins", { items });
