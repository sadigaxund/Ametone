// Adjust (LIB-77): the whole picture behind one cut to its square, and where it was cut.
import { apiGet, apiPut, withQuery } from "./client";
import { readWhole, writeWhole } from "./local/whole";
import { isPhoneLibrary } from "./server";

/** Where a square is cut from a picture: its zoom (1: as large as fits) and the point in its middle, in %. */
export interface Fit { zoom: number; x: number; y: number }
/** Whose picture: a track (its id, or its lasting id right after a save), a playlist, a Browse group, a Shared list, you. */
export interface PictureOf { kind: "track" | "playlist" | "group" | "share" | "me"; id: string | number }
/** `full` in base64, without a prefix. */
export interface Whole { full: string; fit: Fit }

export const groupPicture = (field: string, value: string): PictureOf => ({ kind: "group", id: `${field}\n${value}` });
/** The phone's own tracks keep theirs on the phone. */
const onPhone = (of: PictureOf) => of.kind === "track" && (isPhoneLibrary() || Number(of.id) < 0);

export async function getWhole(of: PictureOf): Promise<Whole | null> {
  if (onPhone(of)) return readWhole(Number(of.id));
  const r = await apiGet<{ full_base64: string | null; fit: Fit | null }>(withQuery("/pictures/full", { kind: of.kind, id: String(of.id) }));
  return r.full_base64 && r.fit ? { full: r.full_base64, fit: r.fit } : null;
}
export const putWhole = (of: PictureOf, w: Whole): Promise<unknown> =>
  onPhone(of) ? writeWhole(Number(of.id), w) : apiPut("/pictures/full", { kind: of.kind, id: String(of.id), full_base64: w.full, fit: w.fit });
/** The cover of a link opened in Import, which the page may show but not read. */
export const sourcePicture = async (url: string) => (await apiGet<{ full_base64: string }>(withQuery("/pictures/source", { url }))).full_base64;
