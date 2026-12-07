// The phone library (docs/plan.md phase 9): the Android app without a server answers the page's API calls here, so
// the Library, player, playlists, Favorites, pins, tags and Stats work as they do against a server. Paths that need
// a server (effects, link import, Shared, accounts, server storage) answer 501 with a sentence saying so.
import type { LibraryPatch } from "../library";
import type { PlaylistBody, PlaylistDetail } from "../playlists";
import type { StatsRange } from "../stats";
import { phoneDoc, saveSoon } from "./db";
import { asItem, editTrack } from "./library";
import { phonePlugin } from "./native";
import { buildReport, recordListen } from "./report";

const NEEDS_SERVER = "This needs an Ametone server: connect one in Settings › Library.";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const fail = (status: number, detail: string) => json({ detail }, status);
const stamp = () => new Date().toISOString().slice(0, 19);

/** Answer one API call from the phone library. */
export async function phoneFetch(method: string, pathAndQuery: string, body: unknown): Promise<Response> {
  const url = new URL(pathAndQuery, "http://phone");
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const d = await phoneDoc();
  const items = () => d.tracks.map(asItem);
  const track = (id: string) => d.tracks.find((t) => t.id === Number(id));
  const [a, b, c] = parts;
  const key = `${method} /${a ?? ""}`;

  if (key === "GET /config") {
    return json({ version: __AMETONE_VERSION__, browser_download_mode: false, save_directory: null, library: { mode: "phone" }, sources: [], auth: { enabled: false, user: null } });
  }
  if (a === "library") {
    if (method === "GET" && !b) return json({ items: items() });
    if (method === "GET" && b === "sizes") return json({ sizes: Object.fromEntries(d.tracks.map((t) => [t.id, t.size])), compact: {} });
    const t = b ? track(b) : undefined;
    if (!t) return fail(404, "Track not found");
    if (method === "GET" && !c) return json({ ...asItem(t), effects: {} });
    if (method === "PATCH" && c === "favorite") {
      t.favorite = !!(body as { favorite?: boolean }).favorite;
      saveSoon();
      return json({ favorite: t.favorite });
    }
    if (method === "POST" && c === "played") {
      t.play_count++;
      t.last_played = stamp().replace("T", " ");
      saveSoon();
      return json({ play_count: t.play_count, last_played: t.last_played });
    }
    if (method === "PATCH" && !c) {
      await editTrack(t, body as LibraryPatch);
      return json({ ...asItem(t), effects: {} });
    }
    if (method === "DELETE" && !c) {
      // The file goes from the Music Folder (the folder's own permission is enough), then the track from the library.
      const p = phonePlugin();
      if (!p?.deleteFiles) return fail(501, "This version of the app cannot delete files: update it.");
      const r = await p.deleteFiles({ uris: [t.uri] }).catch(() => ({ deleted: false }));
      if (!r.deleted) return fail(409, "Android did not delete the file. Choose the Music Folder again in Settings › Library and allow it, then try once more.");
      d.tracks = d.tracks.filter((x) => x !== t);
      for (const pl of d.playlists) pl.track_ids = pl.track_ids.filter((id) => id !== t.track_id);
      if (d.links) for (const [k, l] of Object.entries(d.links)) if (l.phone === t.track_id) delete d.links[k];
      saveSoon();
      return json({ deleted: true });
    }
    return fail(501, NEEDS_SERVER);
  }
  if (a === "playlists") return playlists(d, method, b, c, parts[3], body);
  if (key === "GET /pins") return json({ items: d.pins });
  if (key === "PUT /pins") {
    d.pins = (body as { items: typeof d.pins }).items ?? [];
    saveSoon();
    return json({ items: d.pins });
  }
  if (key === "GET /fx-presets") return json(d.fx ?? { eq: [], looks: [], looks_order: [], looks_hidden: [] });
  if (key === "PUT /fx-presets") { d.fx = body; saveSoon(); return json(body); }
  if (key === "GET /facets") return json({});
  if (key === "GET /stats") return json(buildReport(d, (url.searchParams.get("range") as StatsRange) || "month", items()));
  if (key === "POST /stats" && b === "listen") { recordListen(d, body as Parameters<typeof recordListen>[1]); return json({ ok: true }); }
  if (key === "POST /stats" && b === "ambience") return json({ ok: true });
  if (key === "GET /suggestions") {
    const field = url.searchParams.get("field") || "artist", q = (url.searchParams.get("q") || "").toLowerCase();
    const pick = (it: ReturnType<typeof asItem>) => (field === "artist" ? it.artists : field === "genre" ? it.genres : field === "album" ? it.albums : field === "year" ? [String(it.year ?? "")] : []);
    return json({ suggestions: [...new Set(items().flatMap(pick))].filter((v) => v && v.toLowerCase().includes(q)).slice(0, 12) });
  }
  if (key === "GET /shares") return json({ shares: [] });
  if (key === "GET /playback") return json({ list_version: 0, list: [] });
  return fail(501, NEEDS_SERVER);
}

function playlists(d: Awaited<ReturnType<typeof phoneDoc>>, method: string, pid?: string, sub?: string, tid?: string, body?: unknown): Response {
  const summary = (p: PlaylistDetail) => ({ ...p, count: p.track_ids.length });
  const pb = (body ?? {}) as PlaylistBody & { ids?: string[]; track_id?: string };
  if (method === "GET" && !pid) return json({ items: [...d.playlists].sort((x, y) => x.position - y.position).map(summary) });
  if (method === "POST" && !pid) {
    const p: PlaylistDetail = { id: Math.random().toString(36).slice(2, 14), name: pb.name?.trim() || "Untitled", kind: pb.kind ?? "manual",
      filters: pb.filters ?? [], sort: pb.sort ?? {}, has_cover: false, count: 0, position: d.playlists.length, updated_at: stamp(), track_ids: [] };
    d.playlists.push(p);
    saveSoon();
    return json(summary(p));
  }
  if (method === "POST" && pid === "reorder") {
    (pb.ids ?? []).forEach((id, i) => { const p = d.playlists.find((x) => x.id === id); if (p) p.position = i; });
    saveSoon();
    return json({ ok: true });
  }
  const p = d.playlists.find((x) => x.id === pid);
  if (!p) return fail(404, "Playlist not found");
  if (method === "GET" && !sub) return json(summary(p));
  if (method === "GET" && sub === "cover") return fail(404, "No cover");
  if (method === "DELETE" && !sub) { d.playlists = d.playlists.filter((x) => x !== p); saveSoon(); return json({ deleted: true }); }
  if (method === "PATCH" && !sub) {
    if (pb.name !== undefined) p.name = pb.name.trim() || p.name;
    if (pb.kind) p.kind = pb.kind;
    if (pb.filters) p.filters = pb.filters;
    if (pb.sort) p.sort = pb.sort;
    if (pb.track_ids) { const known = new Set(p.track_ids); const first = pb.track_ids.filter((t) => known.has(t)); p.track_ids = [...first, ...p.track_ids.filter((t) => !first.includes(t))]; }
  } else if (method === "POST" && sub === "tracks") {
    if (pb.track_id && !p.track_ids.includes(pb.track_id)) p.track_ids.push(pb.track_id);
  } else if (method === "DELETE" && sub === "tracks" && tid) {
    p.track_ids = p.track_ids.filter((t) => t !== tid);
  } else return fail(501, NEEDS_SERVER);
  p.updated_at = stamp();
  saveSoon();
  return json(summary(p));
}

/**
 * The app on a server, with the phone's folders beside it (docs/plan.md 9c): phone tracks there carry negative ids,
 * so calls about them (audio, cover, plays, Favorites, edits) are answered here with the real id, and the answer's
 * ids are negative again. Null when `path` is not about a phone track.
 */
export function phoneSide(path: string): string | null {
  const m = /^\/library\/-(\d+)(\/.*|\?.*)?$/.exec(path);
  return m ? `/library/${m[1]}${m[2] ?? ""}` : null;
}

export async function phoneSideFetch(method: string, path: string, body: unknown): Promise<Response> {
  const r = await phoneFetch(method, path, body);
  const text = await r.text();
  try {
    const v = JSON.parse(text) as Record<string, unknown>;
    if (typeof v.id === "number" && v.id > 0) v.id = -v.id;
    return new Response(JSON.stringify(v), { status: r.status, headers: { "content-type": "application/json" } });
  } catch {
    return new Response(text, { status: r.status });
  }
}
