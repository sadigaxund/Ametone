import { create } from "zustand";
import type { ScannedFile } from "@/api/local/native";

/** The phone's own library: the file open in Import's editor (docs/plan.md 15.4c), before it is copied in. */
export const usePhoneImport = create<{ file: ScannedFile | null; saving: boolean }>(() => ({ file: null, saving: false }));
