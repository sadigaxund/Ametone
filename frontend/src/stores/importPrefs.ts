// Delete After Import (docs/plan.md 15.4d): a device setting, off by default; and where the file open in Import came
// from on this device, so its original can go once the import is confirmed.
import { create } from "zustand";

const KEY = "ametone.import.deleteAfter";
const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export const useImportPrefs = create<{ deleteAfter: boolean; origin: string[] }>(() => ({ deleteAfter: read(), origin: [] }));

export function setDeleteAfter(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* this session only */
  }
  useImportPrefs.setState({ deleteAfter: on });
}
