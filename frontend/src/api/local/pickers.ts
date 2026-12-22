// Which system pickers this Android device has. A TV may have none; what needs a missing one is disabled in place.
import { create } from "zustand";
import { musicFolder } from "./library";
import { phonePlugin } from "./native";

interface Pickers {
  /** Choosing a folder, choosing files, saving a file, choosing a backup. */
  folder: boolean;
  open: boolean;
  save: boolean;
  get: boolean;
  /** No Music Folder, and none can be chosen: nothing can be saved into it. */
  noFolder: boolean;
}

export const usePickers = create<Pickers>(() => ({ folder: true, open: true, save: true, get: true, noFolder: false }));

export const NO_FOLDER_PICKER = "This device has no folder picker.";

/** Ask Android once, at the start. An older app does not know the question: everything stays on, as before. */
export async function loadPickers() {
  const has = await phonePlugin()?.pickers?.().catch(() => null);
  if (!has) return;
  usePickers.setState({ ...has, noFolder: !has.folder && !(await musicFolder()) });
}
