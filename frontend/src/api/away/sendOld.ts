// The waiting changes for a server from before POST /changes (2026.12.8 and older): one request per change, as its
// apps did. Such a server knows no times for edits: where both sides changed a detail, its own value stays.
import type { LibraryItem } from "../library";
import type { PlaylistDetail } from "../playlists";
import { SIGNED_OUT_EVENT } from "../server";
import { nobody, send, type Outcome } from "./send";
import { dequeue, type Op } from "./store";
import { PL } from "./writes";
import { trackKey } from "@/util/trackKey";

export async function sendOld(ops: Op[], sent: { late: number; refused: number }): Promise<Outcome> {
  let ids: Map<string, number> | null = null;
  const ask = async (method: string, path: string, body?: unknown): Promise<Response | Outcome> => {
    const r = await send(method, path, body).catch(() => null);
    if (!r || nobody(r)) return "away";
    if (r.status === 401) {
      window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
      return "signed-out";
    }
    return r.status >= 500 ? "some" : r;
  };
  const gone = (op: Op) => {
    sent.late++;
    return dequeue(op.n!);
  };
  for (const op of ops) {
    let { body, path } = op;
    if (op.tid || op.tids) {
      // The server's current ids for these tracks (a new cache folder numbers them anew).
      if (!ids) {
        const r = await ask("GET", "/library");
        if (typeof r === "string") return r;
        ids = new Map(((await r.json()) as { items: LibraryItem[] }).items.map((it) => [trackKey(it), it.id]));
      }
      if (op.tids) body = { ...(body as object), ids: op.tids.map((t) => ids!.get(t)).filter((x) => x !== undefined) };
      const id = op.tid ? ids.get(op.tid) : 0;
      if (id === undefined) { await gone(op); continue; } // deleted meanwhile
      if (op.tid) path = path.replace(/^\/library\/\d+/, `/library/${id}`);
    }
    // A new order is applied to the server's current list: its tracks in this order, then any it gained meanwhile.
    if (op.method === "PATCH" && PL.test(op.path)) {
      const cur = await ask("GET", op.path);
      if (typeof cur === "string") return cur;
      if (!cur.ok) { await gone(op); continue; }
      const theirs = ((await cur.json()) as PlaylistDetail).track_ids;
      const mine = (op.body as { track_ids: string[] }).track_ids.filter((x) => theirs.includes(x));
      body = { track_ids: [...mine, ...theirs.filter((x) => !mine.includes(x))] };
    }
    const r = await ask(op.method, path, body);
    if (typeof r === "string") return r;
    if (!r.ok && r.status !== 404) sent.refused++;
    await gone(op);
  }
  return "done";
}
