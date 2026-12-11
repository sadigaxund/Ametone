// Changes made while the server is away (docs/plan.md 9b): Favorites, plays, tag edits and playlist steps wait here,
// show at once in the remembered lists, and are sent on reconnect under the merge rules (backend merge.py).
// Listens have their own queue (features/player/listen.ts) and are not taken here.
import type { LibraryItem } from "../library";
import type { PlaylistDetail, PlaylistSummary } from "../playlists";
import { amend, dequeue, enqueue, queued, recall, replaceOp } from "./store";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const AWAY_DETAIL = "The server is away: this needs it. Changes to Favorites, plays, tags and playlists wait and are sent when it answers.";
const now = () => new Date().toISOString();

const TRACK = /^\/library\/(\d+)$/;
const FAV = /^\/library\/(\d+)\/favorite$/;
const PLAYED = /^\/library\/(\d+)\/played$/;
const PL = /^\/playlists\/([^/]+)$/;
const PL_ADD = /^\/playlists\/([^/]+)\/tracks$/;
const PL_DEL = /^\/playlists\/([^/]+)\/tracks\/([^/]+)$/;

async function items(): Promise<LibraryItem[]> {
  const v = await recall("/library");
  return v ? (JSON.parse(v.text) as { items: LibraryItem[] }).items : [];
}

async function patchItem(id: number, fn: (it: LibraryItem) => LibraryItem) {
  await amend<{ items: LibraryItem[] }>("/library", (d) => ({ ...d, items: d.items.map((it) => (it.id === id ? fn(it) : it)) }));
  await amend<LibraryItem>(`/library/${id}`, fn);
}

async function patchPlaylist(pid: string, fn: (ids: string[]) => string[]): Promise<PlaylistDetail | undefined> {
  let out: PlaylistDetail | undefined;
  await amend<PlaylistDetail>(`/playlists/${pid}`, (p) => (out = { ...p, track_ids: fn(p.track_ids), count: fn(p.track_ids).length }));
  if (out) {
    const count = out.count;
    await amend<{ items: PlaylistSummary[] }>("/playlists", (d) => ({ ...d, items: d.items.map((p) => (p.id === decodeURIComponent(pid) ? { ...p, count } : p)) }));
  }
  return out;
}

const playlistName = async (pid: string) => {
  const v = await recall("/playlists");
  return v ? (JSON.parse(v.text) as { items: PlaylistSummary[] }).items.find((p) => p.id === decodeURIComponent(pid))?.name : undefined;
};

/** A write while away: queued and answered from the remembered lists, or refused with a sentence saying why. */
export async function writeAway(method: string, path: string, body: unknown): Promise<Response> {
  const p = path.split("?")[0]!;
  let m: RegExpMatchArray | null;
  const tidOf = async (id: number) => {
    const it = (await items()).find((x) => x.id === id);
    return it ? it.track_id || it.youtube_id : undefined;
  };
  if (method === "PATCH" && (m = p.match(FAV))) {
    const id = Number(m[1]), favorite = !!(body as { favorite?: boolean }).favorite;
    await enqueue({ method, path: p, tid: await tidOf(id), body: { favorite, at: now() } });
    await patchItem(id, (it) => ({ ...it, favorite }));
    return json({ favorite });
  }
  if (method === "POST" && (m = p.match(PLAYED))) {
    const id = Number(m[1]);
    await enqueue({ method, path: p, tid: await tidOf(id) });
    let out = { play_count: 0, last_played: now().slice(0, 19).replace("T", " ") };
    await patchItem(id, (it) => ({ ...it, play_count: (out = { ...out, play_count: it.play_count + 1 }).play_count, last_played: out.last_played }));
    return json(out);
  }
  if (method === "PATCH" && (m = p.match(TRACK))) {
    const id = Number(m[1]);
    const edit = { ...(body as Record<string, unknown>) };
    delete edit.thumbnail_base64; // a new cover needs the server (it is written into the file there)
    const it = (await items()).find((x) => x.id === id);
    if (!it) return json({ detail: AWAY_DETAIL }, 503);
    // The values this edit started from, so the server can merge per field. A second edit of the same track keeps
    // the first one's starting point.
    const earlier = (await queued()).find((o) => o.method === "PATCH" && o.path === p);
    const base = (earlier?.body as { base?: unknown } | undefined)?.base ?? {
      title: it.title, subtitle: it.subtitle ?? "", artists: it.artists, albums: it.albums, genres: it.genres, year: it.year,
      custom_tags: Object.entries(it.custom_fields ?? {}).map(([key, value]) => ({ key, value: Array.isArray(value) ? value.join("; ") : value })),
    };
    if (earlier) await replaceOp({ ...earlier, body: { ...edit, base } });
    else await enqueue({ method, path: p, tid: it.track_id || it.youtube_id, body: { ...edit, base } });
    const tags = edit.custom_tags as { key: string; value: string }[] | undefined;
    let out: LibraryItem | undefined;
    await patchItem(id, (x) => (out = {
      ...x, ...(edit as Partial<LibraryItem>), unresolved: false,
      ...(tags ? { custom_fields: Object.fromEntries(tags.filter((t) => t.key).map((t) => [t.key, t.value])) } : {}),
    }));
    return json({ ...(out ?? it), effects: {} });
  }
  if (method === "POST" && (m = p.match(PL_ADD))) {
    const pid = m[1]!, tid = (body as { track_id: string }).track_id;
    const out = await patchPlaylist(pid, (ids) => [...ids.filter((x) => x !== tid), tid]);
    if (!out) return json({ detail: AWAY_DETAIL }, 503);
    await enqueue({ method, path: p, body, label: out.name });
    return json(out);
  }
  if (method === "DELETE" && (m = p.match(PL_DEL))) {
    const pid = m[1]!, tid = decodeURIComponent(m[2]!);
    const out = await patchPlaylist(pid, (ids) => ids.filter((x) => x !== tid));
    if (!out) return json({ detail: AWAY_DETAIL }, 503);
    await enqueue({ method, path: p, label: out.name });
    return json(out);
  }
  if (method === "PATCH" && (m = p.match(PL)) && body && Object.keys(body).length === 1 && Array.isArray((body as { track_ids?: unknown }).track_ids)) {
    const order = (body as { track_ids: string[] }).track_ids;
    const out = await patchPlaylist(m[1]!, () => order);
    if (!out) return json({ detail: AWAY_DETAIL }, 503);
    await enqueue({ method, path: p, body, label: out.name });
    return json(out);
  }
  return json({ detail: AWAY_DETAIL }, 503);
}

export const pendingCount = async () => (await queued()).length;

/**
 * Send the waiting changes in order. Returns sentences for the changes the server did not take (a playlist deleted
 * meanwhile, a tag both sides changed), or null when the server stopped answering (the rest wait).
 */
export async function flushAway(send: (method: string, path: string, body?: unknown) => Promise<Response>): Promise<string[] | null> {
  const notes: string[] = [];
  let ids: Map<string, number> | null = null;
  for (const op of await queued()) {
    let body = op.body;
    let path = op.path;
    if (op.tid) {
      // The server's current id for this track (ids change when it restarts).
      if (!ids) {
        const r = await send("GET", "/library").catch(() => null);
        if (!r?.ok) return null;
        ids = new Map(((await r.json()) as { items: LibraryItem[] }).items.map((it) => [it.track_id || it.youtube_id, it.id]));
      }
      const id = ids.get(op.tid);
      if (id === undefined) { notes.push("A track changed here was removed from the server, so that change was dropped."); await dequeue(op.n!); continue; }
      path = path.replace(/^\/library\/\d+/, `/library/${id}`);
    }
    // A new order is applied to the server's current list: its tracks in the phone's order, then any the server
    // gained meanwhile (in their place at the end); tracks the server removed stay removed.
    if (op.method === "PATCH" && PL.test(op.path)) {
      const cur = await send("GET", op.path).catch(() => null);
      if (!cur) return null;
      if (cur.status === 404) { notes.push(`"${op.label ?? "A playlist"}" was deleted on the server, so its new order was dropped.`); await dequeue(op.n!); continue; }
      const ids = ((await cur.json()) as PlaylistDetail).track_ids;
      const mine = (op.body as { track_ids: string[] }).track_ids.filter((x) => ids.includes(x));
      body = { track_ids: [...mine, ...ids.filter((x) => !mine.includes(x))] };
    }
    const r = await send(op.method, path, body).catch(() => null);
    if (!r || r.status >= 500) return null;
    if (r.status === 404 && op.path.startsWith("/playlists/")) notes.push(`"${op.label ?? (await playlistName(op.path.split("/")[2]!)) ?? "A playlist"}" was deleted on the server, so changes to it were dropped.`);
    else if (r.ok && TRACK.test(op.path)) {
      const res = (await r.json().catch(() => ({}))) as { kept_server?: string[]; title?: string };
      const kept = res.kept_server;
      if (kept?.length) notes.push(`"${res.title ?? "A track"}" was changed on both sides: the server's ${kept.map((k) => k.replace(/^custom:/, "")).join(", ")} stayed.`);
    }
    await dequeue(op.n!);
  }
  return notes;
}
