// Phone files uploaded to the server (docs/plan.md 9c, Upload only). The server track keeps a link to the phone file
// it came from: it counts as kept on this device and plays from that file, so no second copy is downloaded. The link
// goes when the phone file is gone or changed (a rescan checks).
import type { LibraryItem } from "../library";
import { importFiles } from "../library";
import { loadedDoc, phoneDoc, saveSoon, type PhoneDoc, type PhoneTrack } from "./db";
import { fileSrc } from "./native";

/** The phone file a server track was uploaded from, while it is unchanged. */
export function linkedFile(serverTrackId: string): PhoneTrack | undefined {
  const d = loadedDoc();
  const l = d?.links?.[serverTrackId];
  if (!d || !l) return undefined;
  const t = d.tracks.find((x) => x.track_id === l.phone);
  return t && !t.missing && t.size === l.size ? t : undefined;
}

/** The server track a phone track was uploaded as (by its link). */
export function uploadedAs(d: PhoneDoc, phoneTrackId: string): string | undefined {
  return Object.entries(d.links ?? {}).find(([, l]) => l.phone === phoneTrackId)?.[0];
}

/** Link a Music Folder file to a server track (an upload, or Save to Music Folder). */
export function link(d: PhoneDoc, serverTrackId: string, t: PhoneTrack) {
  d.links = { ...(d.links ?? {}), [serverTrackId]: { phone: t.track_id, size: t.size, updated_at: t.updated_at } };
  saveSoon();
}

/** After a scan: drop links whose phone file is gone or changed. */
export function pruneLinks(d: PhoneDoc) {
  if (!d.links) return;
  const byId = new Map(d.tracks.map((t) => [t.track_id, t]));
  for (const [k, l] of Object.entries(d.links)) {
    const t = byId.get(l.phone);
    if (!t || (!t.missing && t.size !== l.size)) delete d.links[k];
  }
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Server tracks that are a phone file without a link (uploaded another way): the same title, the same artists and a
 * length within 2 s. They are linked, so they too play from the phone and are not copied twice.
 */
export async function linkMatches(server: LibraryItem[]) {
  const d = await phoneDoc();
  const linked = new Set(Object.values(d.links ?? {}).map((l) => l.phone));
  const key = (title: string, artists: string[]) => `${norm(title)}\u0000${artists.map(norm).sort().join("\u0001")}`;
  const byKey = new Map<string, LibraryItem[]>();
  for (const it of server) {
    if (!it.artists.length || d.links?.[it.track_id]) continue;
    const k = key(it.title, it.artists);
    byKey.set(k, [...(byKey.get(k) ?? []), it]);
  }
  let n = 0;
  for (const t of d.tracks) {
    if (linked.has(t.track_id)) continue;
    const g = { ...t.tags, ...(t.edit ?? {}) };
    const hit = (byKey.get(key(g.title, g.artists)) ?? []).find((it) => Math.abs((it.duration || 0) - t.duration) <= 2);
    if (hit && !d.links?.[hit.track_id]) { link(d, hit.track_id, t); n++; }
  }
  return n;
}

/**
 * Upload phone tracks to the server (each file as it is, in its folder's name); returns how many went and, for each,
 * the phone track and the server track it is now linked to.
 */
export async function uploadTracks(ids: number[]): Promise<{ sent: number; errors: string[]; pairs: { phone: string; server: string }[] }> {
  const d = await phoneDoc();
  const errors: string[] = [];
  const pairs: { phone: string; server: string }[] = [];
  let sent = 0;
  for (const id of ids) {
    const t = d.tracks.find((x) => x.id === id);
    if (!t || t.missing || uploadedAs(d, t.track_id)) continue;
    const folder = d.folders.find((f) => f.uri === t.folder)?.name ?? "Phone";
    try {
      const blob = await fetch(fileSrc(t.uri)).then((r) => { if (!r.ok) throw new Error("the phone did not give the file"); return r.blob(); });
      const r = await importFiles([new File([blob], `${folder}/${t.rel}`, { type: blob.type })]);
      // Already on the server (the same file): link to that track instead of copying it again.
      const got = r.imported[0] ?? (r.already?.[0]?.track_id ? { track_id: r.already[0].track_id } : undefined);
      if (!got) { errors.push(`${t.name}: ${r.errors[0]?.error ?? "not taken"}`); continue; }
      link(d, got.track_id, t);
      pairs.push({ phone: t.track_id, server: got.track_id });
      sent++;
    } catch (e) {
      errors.push(`${t.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { sent, errors, pairs };
}
