// The ticked details taken over: into the open editor, or saved into a library song.
import { foundCover, getTrack, patchTrack, type LibraryItem, type LibraryPatch } from "@/api";
import { toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { mergeRow } from "@/features/library/rows";
import { newTagRow } from "@/features/metadata/tags";
import { updateTrack } from "@/features/player";
import { savedDelimiter, useMeta, type MetaState } from "@/stores/downloadMeta";
import { applied, coverOf, mineOfTrack, patchOf, type DetailRow, type Mine } from "./plan";

const MINE = (m: MetaState): Mine => ({
  title: m.title, subtitle: m.subtitle, artists: m.artists, albums: m.albums, genres: m.genres, year: m.year, cover: null,
  tags: m.tags.map((t) => ({ key: t.key, values: t.values })),
});
export const mineOfEditor = MINE;

/** Details into the editor's card; rows that are there keep their place. */
export function intoCard(now: Mine) {
  const m = useMeta.getState();
  const tags = now.tags.map((t, i) => (m.tags[i] && m.tags[i].key === t.key ? { ...m.tags[i], values: t.values } : newTagRow(t.key, t.values)));
  m.patch({ title: now.title, subtitle: now.subtitle, artists: now.artists, albums: now.albums, genres: now.genres, year: now.year, tags });
}

/** The editor's card filled; its own Save saves. */
export async function takeIntoEditor(rows: DetailRow[]): Promise<boolean> {
  const cid = coverOf(rows);
  try {
    if (cid) {
      const b64 = await foundCover(cid);
      useMeta.getState().patch({ thumbSrc: `data:image/jpeg;base64,${b64}`, thumbBase64: b64 });
    }
  } catch (e) {
    toastFail("Could not get the picture", "Found cover failed", e);
    return false;
  }
  intoCard(applied(MINE(useMeta.getState()), rows));
  return true;
}

/** One library song's changes saved, shown at once in the list and the player. */
export async function saveTrack(item: LibraryItem, patch: LibraryPatch & { base?: LibraryPatch }, cover?: string): Promise<boolean> {
  try {
    const d = await patchTrack(item.id, { ...patch, ...(cover ? { thumbnail_base64: cover } : {}) });
    updateTrack(d.id, (t) => ({ ...t, ...d, ...(cover ? { cover_hash: undefined } : {}) }));
    mergeRow(d, !!cover);
    toastInfo("Changes saved");
    return true;
  } catch (e) {
    toastFail("Could not save this track", "Details save failed", e);
    return false;
  }
}

export async function saveFound(item: LibraryItem, rows: DetailRow[]): Promise<boolean> {
  const cid = coverOf(rows);
  let cover: string | undefined, now: LibraryItem;
  try {
    if (cid) cover = await foundCover(cid);
    now = await getTrack(item.id); // as it is now
  } catch (e) {
    toastFail("Could not save this track", "Details save failed", e);
    return false;
  }
  const was = mineOfTrack(now);
  return saveTrack(item, patchOf(was, applied(was, rows), now.delimiter || savedDelimiter()), cover);
}
