import { create } from "zustand";
import type { SourceSearchResult } from "@/api";

/** What the editor waits for before it has a source (`limitReason` then says it). */
export const WAITING = { link: "Looking up the link", file: "Waiting for the file", original: "Loading the original" } as const;

export interface SourceState {
  /** A source is hydrated: preview, options and action bar are shown. */
  loaded: boolean;
  /** URL / search-terms field: input text only, never read by downstream requests (they use `url` / `sourceId`). */
  urlText: string;
  videoId: string;
  /** Set for uploads; null for a link.  */
  sourceId: string | null;
  /** The link the current source was resolved from. */
  url: string;
  lossless: boolean;
  srcLabel: string;
  duration: number;
  canPreview: boolean;
  limitReason: string;
  originalThumb: string;
  /** Search button spinner (search / upload in flight). */
  busy: boolean;
  results: SourceSearchResult[];
  /** A link to several is being listed: the results show loading rows. */
  listing: boolean;
  /** The words of the last search when it found nothing, said in the results' place. */
  noResults: string;
  /** The source picked for search (the picker shows with two or more); "" = none yet: This Phone in the app, else the first. */
  searchSource: string;
  /** Hidden once a keyword search starts, until New. */
  dropHidden: boolean;
  isCached: boolean;
  /** A picked file is on its way to the server (the editor is already open): 0-100, null when not uploading. */
  uploadPct: number | null;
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
  srcLabel: "",
  duration: 0,
  canPreview: true,
  limitReason: "",
  originalThumb: "",
  busy: false,
  results: [],
  listing: false,
  noResults: "",
  searchSource: "",
  dropHidden: false,
  isCached: false,
  uploadPct: null,
  focusRequest: false,
};

interface SourceActions {
  patch: (p: Partial<SourceState>) => void;
  reset: () => void;
}

/** What the preview waits for, or "". */
export const waitingFor = (s: SourceState) => (!s.canPreview && (Object.values(WAITING) as string[]).includes(s.limitReason) ? s.limitReason : "");

export const useSource = create<SourceState & SourceActions>((set) => ({
  ...initial,
  patch: (p) => set(p),
  reset: () => set(initial),
}));
