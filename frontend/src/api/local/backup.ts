// A backup file of the phone library (docs/plan.md 9b, Q1): everything in the app's own document (folders, tag
// edits, playlists, Favorites, plays, pins, stats). The music files are not in it; they stay in their folders.
import { phoneDoc, replaceDoc, type PhoneDoc } from "./db";
import { scanFolder } from "./library";
import { phonePlugin } from "./native";

const KIND = "ametone-phone-library";

/** Save a backup through the system's save dialog. False when the user cancelled. */
export async function exportBackup(): Promise<boolean> {
  const p = phonePlugin();
  if (!p) throw new Error("Backups need the Android app.");
  const d = await phoneDoc();
  const data = JSON.stringify({ kind: KIND, version: 1, saved_at: new Date().toISOString(), doc: d });
  const r = await p.saveFile({ name: `Ametone Backup ${new Date().toISOString().slice(0, 10)}.json`, mime: "application/json", data });
  return !!r.uri;
}

/**
 * Replace the phone library's data with a backup, then read its folders again. Folders the app may no longer read
 * (another phone, or the app was reinstalled) are named: picking each again keeps its plays and edits.
 */
function ownPlace(uri: unknown): boolean {
  if (typeof uri !== "string") return false;
  if (uri.startsWith("content://")) return true;
  return uri.startsWith("file://") && /\/files\/library\/[^/]+(\/|$)/.test(uri) && !uri.includes("/../") && !uri.includes("%2e%2e");
}

export async function importBackup(file: File): Promise<{ tracks: number; unreadable: string[] }> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new Error("Could not read that file.");
  }
  let parsed: { kind?: string; doc?: PhoneDoc };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    throw new Error("That file is not an Ametone backup.");
  }
  if (parsed.kind !== KIND || !parsed.doc || !Array.isArray(parsed.doc.tracks)) throw new Error("That file is not an Ametone backup.");
  // Only places this app could have made itself: a folder picked in the system picker (content:) or one it copied
  // in (file: under its own files/library). A backup file is just text: it must not point the app at other paths.
  const folders = (Array.isArray(parsed.doc.folders) ? parsed.doc.folders : []).filter((f) => ownPlace(f?.uri));
  const keep = new Set(folders.map((f) => f.uri));
  const tracks = parsed.doc.tracks.filter((t) => keep.has(t?.folder) && ownPlace(t?.uri));
  const d = await replaceDoc({ ...parsed.doc, folders, tracks });
  const unreadable: string[] = [];
  for (const f of d.folders) {
    try {
      await scanFolder(d, f);
    } catch {
      unreadable.push(f.name);
    }
  }
  return { tracks: d.tracks.length, unreadable };
}
