import { create } from "zustand";
import type { YtSearchResult } from "@/api";

export interface SourceState {
  /** A source is hydrated: preview, options and action bar are shown. */
  loaded: boolean;
  /** URL / search-terms field: input text only, never read by downstream requests (they use `url` / `sourceId`). */
  urlText: string;
  videoId: string;
  /** Set for uploads; null for YouTube. */
  sourceId: string | null;
  /** YouTube URL the current source was resolved from. */
  url: string;
  lossless: boolean;
  srcLabel: string;
  duration: number;
  canPreview: boolean;
  limitReason: string;
  originalThumb: string;
  /** Search button spinner (search / upload in flight). */
  busy: boolean;
  results: YtSearchResult[];
  /** Hidden once a keyword search starts, until New. */
  dropHidden: boolean;
  isCached: boolean;
  /** New asks the URL field to take focus. */
  focusRequest: boolean;
}

const initial: SourceState = {
  loaded: false,
  urlText: "",
  videoId: "",
  sourceId: null,
  url: "",
  lossless: false,
  srcLabel: "YouTube",
  duration: 0,
  canPreview: true,
  limitReason: "",
  originalThumb: "",
  busy: false,
  results: [],
  dropHidden: false,
  isCached: false,
  focusRequest: false,
};

interface SourceActions {
  patch: (p: Partial<SourceState>) => void;
  reset: () => void;
}

export const useSource = create<SourceState & SourceActions>((set) => ({
  ...initial,
  patch: (p) => set(p),
  reset: () => set(initial),
}));
