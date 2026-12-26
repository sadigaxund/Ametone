// Which song the editor holds, as a key for its search: a library track (t...) or what Import opened (s...).
import { useSource } from "@/stores/downloadSource";
import { useEditTrack } from "@/stores/editTrack";
import { usePhoneImport } from "@/stores/phoneImport";
import { forgetSearch } from "./useSearch";

export function editorSong(): string {
  const ed = useEditTrack.getState().editing;
  if (ed) return `t${ed.detail.id}`;
  const s = useSource.getState();
  return `s${s.sourceId || s.videoId || usePhoneImport.getState().file?.uri || s.url}`;
}

/** Cancel, Save or New: the search goes with the song. */
export const forgetEditorSearch = () => forgetSearch(editorSong());
