import { create } from "zustand";

/** New Shared List (the + on Shared, SHR-29): where you are in it, kept so Back from the Share dialog returns there. */
export interface Chooser {
  open: boolean;
  step: "choose" | "pick";
  tab: string;
  q: string;
  picked: string[];
}
export const CHOOSER: Chooser = { open: false, step: "choose", tab: "lists", q: "", picked: [] };
export const useChooser = create<Chooser>(() => CHOOSER);
export const openNewShared = () => useChooser.setState({ ...CHOOSER, open: true });
