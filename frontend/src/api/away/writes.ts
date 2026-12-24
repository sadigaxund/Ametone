// Which changes wait while the server is away (Favorites, plays, tag edits, playlist steps) and how each shows in the
// remembered lists. Listens have their own queue (features/player/listen.ts).
import type { LibraryItem } from "../library";
import type { PlaylistDetail, PlaylistSummary } from "../playlists";
import { amend, enqueue, newId, queued, recallData, type Op } from "./store";
import { who } from "./who";
import { moreChangeOf } from "./writesMore";
import { trackKey } from "@/util/trackKey";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const AWAY_DETAIL = "The server is away: this needs it. Your other changes wait and are sent when it answers.";
const now = () => new Date().toISOString();

export const TRACK = /^\/library\/(\d+)$/;
export const FAV = /^\/library\/(\d+)\/favorite$/;
export const PLAYED = /^\/library\/(\d+)\/played$/;
export const PL = /^\/playlists\/([^/]+)$/;
export const PL_ADD = /^\/playlists\/([^/]+)\/tracks$/;
export const PL_DEL = /^\/playlists\/([^/]+)\/tracks\/([^/]+)$/;

const items = async () => (await recallData<{ items: LibraryItem[] }>("/library"))?.items ?? [];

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

const playlistName = async (pid: string) =>
  (await recallData<{ items: PlaylistSummary[] }>("/playlists"))?.items.find((p) => p.id === decodeURIComponent(pid))?.name;

/** A change ready to be kept: what is stored, and how it shows at once in the remembered lists. */
export interface Change {
  op: Op;
  /** Put it into the remembered lists (with the server's answer, if it gave one); the answer for the page. */
  apply: (answer?: unknown) => Promise<Response>;
}

/** The writes that wait for the server, or null: this one needs it (a new picture, an import, a setting). `all`: the
 *  other changes of one's own too (writesMore.ts; a server there without feature "changes-all" gets them at once). */
export async function changeOf(method: string, path: string, body: unknown, all = true): Promise<Change | null> {
  const p = path.split("?")[0]!;
  const made = { id: newId(), at: now(), method, path: p };
  let m: RegExpMatchArray | null;
  const tidOf = async (id: number) => {
    const it = (await items()).find((x) => x.id === id);
    return it ? trackKey(it) : undefined;
  };
  if (method === "PATCH" && (m = p.match(FAV))) {
    const id = Number(m[1]), favorite = !!(body as { favorite?: boolean }).favorite, tid = await tidOf(id);
    if (!tid) return null;
    return {
      op: { ...made, tid, body: { favorite, at: made.at } },
      apply: async (answer) => {
        const is = (answer as { favorite?: boolean } | undefined)?.favorite ?? favorite;
        await patchItem(id, (it) => ({ ...it, favorite: is }));
        return json({ favorite: is });
      },
    };
  }
  if (method === "POST" && (m = p.match(PLAYED))) {
    const id = Number(m[1]), tid = await tidOf(id);
    if (!tid) return null;
    return {
      op: { ...made, tid },
      apply: async (answer) => {
        let out = { play_count: 0, last_played: made.at.slice(0, 19).replace("T", " ") };
        await patchItem(id, (it) => ({ ...it, ...(out = { ...out, play_count: it.play_count + 1, ...(answer as object | undefined) }) }));
        return json(out);
      },
    };
  }
  if (method === "PATCH" && (m = p.match(TRACK))) {
    const id = Number(m[1]);
    const edit = { ...(body as Record<string, unknown>) };
    const it = (await items()).find((x) => x.id === id);
    if (!it || edit.base) return null;
    // The values this edit started from (an earlier one that still waits is in them), so the server merges per detail.
    const base = {
      title: it.title, subtitle: it.subtitle ?? "", artists: it.artists, albums: it.albums, genres: it.genres, year: it.year,
      custom_tags: Object.entries(it.custom_fields ?? {}).map(([key, value]) => ({ key, value: Array.isArray(value) ? value.join("; ") : value })),
    };
    return {
      op: { ...made, tid: trackKey(it), body: { ...edit, base } },
      apply: async (answer) => {
        const tags = edit.custom_tags as { key: string; value: string }[] | undefined;
        let out: LibraryItem | undefined;
        await patchItem(id, (x) => (out = answer ? { ...x, ...(answer as Partial<LibraryItem>) } : {
          ...x, ...(edit as Partial<LibraryItem>), unresolved: false,
          ...(tags ? { custom_fields: Object.fromEntries(tags.filter((t) => t.key).map((t) => [t.key, t.value])) } : {}),
        }));
        return json(answer ?? { ...(out ?? it), effects: {} });
      },
    };
  }
  const list = (pid: string, label: string | undefined, change: (ids: string[]) => string[]): Change => ({
    op: { ...made, body, label },
    apply: async (answer) => {
      const out = await patchPlaylist(pid, (ids) => (answer as PlaylistDetail | undefined)?.track_ids ?? change(ids));
      return json(answer ?? out);
    },
  });
  if (method === "POST" && (m = p.match(PL_ADD))) {
    const tid = (body as { track_id: string }).track_id, pid = decodeURIComponent(m[1]!);
    if (!(await recallData(`/playlists/${m[1]!}`))) return { // its tracks were never seen here: only its count changes
      op: { ...made, body, label: await playlistName(m[1]!) },
      apply: async (answer) => {
        if (answer) return json(answer);
        await amend<{ items: PlaylistSummary[] }>("/playlists", (d) => ({ ...d, items: d.items.map((x) => (x.id === pid ? { ...x, count: x.count + 1 } : x)) }));
        return json({ id: pid });
      },
    };
    return list(m[1]!, await playlistName(m[1]!), (ids) => [...ids.filter((x) => x !== tid), tid]);
  }
  if (method === "DELETE" && (m = p.match(PL_DEL))) {
    const tid = decodeURIComponent(m[2]!);
    if (!(await recallData(`/playlists/${m[1]!}`))) return null;
    return list(m[1]!, await playlistName(m[1]!), (ids) => ids.filter((x) => x !== tid));
  }
  if (method === "PATCH" && (m = p.match(PL)) && body && Object.keys(body).length === 1 && Array.isArray((body as { track_ids?: unknown }).track_ids)) {
    const order = (body as { track_ids: string[] }).track_ids;
    if (!(await recallData(`/playlists/${m[1]!}`))) return null;
    return list(m[1]!, await playlistName(m[1]!), () => order);
  }
  return all ? moreChangeOf(made, body) : null;
}

/** A write while away: kept and answered from the remembered lists, or refused with a sentence saying why. */
export async function writeAway(method: string, path: string, body: unknown): Promise<Response> {
  const { thumbnail_base64: cover, ...rest } = (body ?? {}) as Record<string, unknown>;
  const c = await changeOf(method, path, cover === undefined ? body : rest); // a new cover needs the server
  const w = await who();
  if (!c || !w) return json({ detail: AWAY_DETAIL }, 503);
  await enqueue(w.key, c.op);
  return c.apply();
}

export const pendingCount = async () => {
  const w = await who();
  return w ? (await queued(w.key)).length : 0;
};
