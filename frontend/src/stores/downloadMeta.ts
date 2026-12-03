import { create } from "zustand";
import { newTagRow, type TagRow } from "@/features/metadata/tags";

export { newTagRow, type TagRow };


export interface MetaState {
  title: string;
  subtitle: string;
  artists: string[];
  albums: string[];
  genres: string[];
  year: string;
  tags: TagRow[];
  /** Tag separator for multi-value tags. */
  delimiter: string;
  /** Cover shown in the editor (URL or data: URL). */
  thumbSrc: string;
  /** Custom / embedded cover re-embedded on save; null = keep the source's own. */
  thumbBase64: string | null;
  format: "auto" | "mp3" | "flac" | "wav";
  fnameCustomOn: boolean;
  fnameCustom: string;
}


const initial: MetaState = {
  title: "",
  subtitle: "",
  artists: [],
  albums: [],
  genres: [],
  year: "",
  tags: [],
  delimiter: "|",
  thumbSrc: "",
  thumbBase64: null,
  format: "auto",
  fnameCustomOn: false,
  fnameCustom: "",
};

interface MetaActions {
  patch: (p: Partial<MetaState>) => void;
  updateTag: (id: number, p: Partial<Omit<TagRow, "id">>) => void;
  removeTag: (id: number) => void;
  addTag: () => void;
  /** Per-source reset of the custom filename override. */
  resetFilename: () => void;
  /** New: clear fields (the delimiter and export format are kept, like the old UI). */
  resetFields: () => void;
}

export const useMeta = create<MetaState & MetaActions>((set) => ({
  ...initial,
  patch: (p) => set(p),
  updateTag: (id, p) => set((s) => ({ tags: s.tags.map((t) => (t.id === id ? { ...t, ...p } : t)) })),
  removeTag: (id) => set((s) => ({ tags: s.tags.filter((t) => t.id !== id) })),
  addTag: () => set((s) => ({ tags: [...s.tags, newTagRow()] })),
  resetFilename: () => set({ fnameCustomOn: false, fnameCustom: "" }),
  resetFields: () =>
    set({
      title: "", subtitle: "", artists: [], albums: [], genres: [], year: "", tags: [], thumbSrc: "", thumbBase64: null,
      fnameCustomOn: false, fnameCustom: "",
    }),
}));
