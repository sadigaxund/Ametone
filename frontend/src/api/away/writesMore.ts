// The other changes of one's own that wait while the server is away (kind "request" on POST /changes): pins, Looks and
// EQ profiles, playlists, a Shared list's own changes, Trash and Unresolved. Each shows at once in the remembered lists.
import type { LibraryItem } from "../library";
import type { PlaylistDetail, PlaylistSummary } from "../playlists";
import type { ShareLink } from "../shares";
import { amend, recallData, remember } from "./store";
import type { Change } from "./writes";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
type Made = { id: string; at: string; method: string; path: string };
type Body = Record<string, unknown>;
const PICTURE = (b: Body) => !!(b.cover_base64 || b.thumbnail_base64);
const LIB = /^\/library\/(\d+)$/;
const PL = /^\/playlists\/([^/]+)$/;
const SHARE = /^\/shares\/([^/]+)$/;
const RESTORE = /^\/library\/trash\/([^/]+)\/restore$/;
/** Shared-list options that only the server can work out (an end time, a new address, a background). */
const SHARE_SERVER = ["extend", "end", "slug", "bg"];

const items = async () => (await recallData<{ items: LibraryItem[] }>("/library"))?.items ?? [];
const tidOf = (it: LibraryItem) => it.track_id || it.youtube_id;
const lists = (fn: (l: PlaylistSummary[]) => PlaylistSummary[]) => amend<{ items: PlaylistSummary[] }>("/playlists", (d) => ({ ...d, items: fn(d.items) }));
const rows = (fn: (l: LibraryItem[]) => LibraryItem[]) => amend<{ items: LibraryItem[] }>("/library", (d) => ({ ...d, items: fn(d.items) }));
/** Make a list's own Change: the op as kept, and how it shows. */
const change = (made: Made, body: unknown, apply: Change["apply"], extra: Partial<Change["op"]> = {}): Change => ({ op: { ...made, body, ...extra }, apply });

export async function moreChangeOf(made: Made, body: unknown): Promise<Change | null> {
  const { method, path: p } = made, b = (body ?? {}) as Body;
  let m: RegExpMatchArray | null;
  if (method === "PUT" && p === "/pins") {
    return change(made, body, async (answer) => {
      const doc = (answer as Body | undefined) ?? b;
      await remember("/pins", JSON.stringify(doc));
      return json(doc);
    });
  }
  if (method === "PUT" && p === "/fx-presets") {
    return change(made, body, async (answer) => {
      const doc = (answer as Body | undefined) ?? b;
      await remember("/fx-presets", JSON.stringify(doc));
      return json(doc);
    });
  }
  if (method === "POST" && p === "/playlists") {
    if (PICTURE(b)) return null;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, "0")).join("");
    const kept = { ...b, id };
    return change(made, kept, async (answer) => {
      const was = (await recallData<{ items: PlaylistSummary[] }>("/playlists"))?.items ?? [];
      const pl = (answer as PlaylistDetail | undefined) ?? {
        id, name: String(b.name || "Untitled").trim() || "Untitled", kind: b.kind === "dynamic" ? "dynamic" : "manual",
        filters: (b.filters as PlaylistDetail["filters"]) ?? [], sort: (b.sort as PlaylistDetail["sort"]) ?? ({} as PlaylistDetail["sort"]),
        has_cover: false, count: 0, position: was.length, updated_at: made.at, track_ids: [],
      };
      await remember(`/playlists/${pl.id}`, JSON.stringify(pl));
      await lists((l) => [...l.filter((x) => x.id !== pl.id), pl]);
      return json(pl);
    });
  }
  if (method === "POST" && p === "/playlists/reorder") {
    const ids = (b.ids as string[] | undefined) ?? [];
    return change(made, body, async () => {
      await lists((l) => l.map((x) => (ids.includes(x.id) ? { ...x, position: ids.indexOf(x.id) } : x)));
      return json({ ok: true });
    });
  }
  if ((m = p.match(PL)) && (method === "DELETE" || (method === "PATCH" && !Array.isArray(b.track_ids)))) {
    if (PICTURE(b) || "cover_base64" in b) return null;
    const pid = decodeURIComponent(m[1]!);
    if (method === "DELETE") return change(made, body, async () => {
      await lists((l) => l.filter((x) => x.id !== pid));
      return json({ deleted: true });
    });
    const set = Object.fromEntries(Object.entries(b).filter(([k, v]) => ["name", "kind", "filters", "sort"].includes(k) && v != null));
    return change(made, body, async (answer) => {
      let out: PlaylistDetail | undefined = answer as PlaylistDetail | undefined;
      await amend<PlaylistDetail>(`/playlists/${pid}`, (d) => (out ??= { ...d, ...set }));
      await lists((l) => l.map((x) => (x.id === pid ? { ...x, ...set, ...(out ? { name: out.name } : {}) } : x)));
      return json(out ?? { id: pid, ...set });
    });
  }
  if (method === "PATCH" && (m = p.match(SHARE))) {
    if (SHARE_SERVER.some((k) => b[k] != null)) return null;
    const token = decodeURIComponent(m[1]!);
    return change(made, body, async (answer) => {
      let out = answer as ShareLink | undefined;
      await amend<{ shares: ShareLink[] }>("/shares", (d) => ({
        ...d, shares: d.shares.map((s) => {
          if (s.token !== token) return s;
          let ids = (b.track_ids as string[] | undefined) ?? s.track_ids;
          ids = [...ids.filter((t) => !((b.remove as string[] | undefined) ?? []).includes(t)), ...((b.add as string[] | undefined) ?? []).filter((t) => !ids.includes(t))];
          const opts = Object.fromEntries(["title", "allow_save", "show_hearts", "follow"].filter((k) => b[k] != null).map((k) => [k, b[k]]));
          return (out ??= { ...s, ...opts, track_ids: ids });
        }),
      }));
      return out ? json(out) : json({ detail: "This Shared list is not on this device." }, 404);
    });
  }
  if (method === "DELETE" && (m = p.match(LIB))) {
    const it = (await items()).find((x) => x.id === Number(m![1]));
    if (!it) return null;
    const tid = tidOf(it);
    return change(made, body, async (answer) => {
      await remember(`#trashed/${tid}`, JSON.stringify(it)); // for Restore while still away
      await rows((l) => l.filter((x) => tidOf(x) !== tid));
      return json(answer ?? { deleted: true, trashed: { track_id: tid } });
    }, { tid });
  }
  if (method === "POST" && (m = p.match(RESTORE))) {
    const tid = decodeURIComponent(m[1]!);
    return change(made, body, async (answer) => {
      const it = (answer as { item?: LibraryItem } | undefined)?.item ?? (await recallData<LibraryItem>(`#trashed/${tid}`));
      if (it) await rows((l) => [...l.filter((x) => tidOf(x) !== tid), it]);
      return json(answer ?? { restored: true, item: it ?? null });
    });
  }
  if (method === "POST" && (p === "/library/set-aside" || p === "/library/resolve")) {
    const ids = ((b.ids as number[] | undefined) ?? []).map(Number), all = await items();
    const tids = all.filter((x) => ids.includes(x.id)).map(tidOf);
    const aside = p === "/library/set-aside";
    return change(made, body, async (answer) => {
      await rows((l) => l.map((x) => (tids.includes(tidOf(x)) ? { ...x, unresolved: aside } : x)));
      return json(answer ?? (aside ? { ids } : { resolved: ids.length, ids }));
    }, { tids });
  }
  return null;
}
