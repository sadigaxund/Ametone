// Sends the waiting changes (SRV-40) in order, up to 100 at a time, one sender also with two tabs open. A change leaves
// the device only once the server answered for it. Without POST /changes: sendOld.ts.
import { apiUrl, authHeaders, SIGNED_OUT_EVENT } from "../server";
import { isRequest, join } from "./join";
import { dequeue, queued } from "./store";
import { sendOld } from "./sendOld";
import { noPacks, who } from "./who";

/** `away`: the server did not answer, the rest waits. `signed-out`: it wants a new sign-in first. `some`: it answered,
 *  and could not make a few of them right now. */
export type Outcome = "done" | "away" | "signed-out" | "some";
export interface Answer {
  status: number;
  answer?: unknown;
  detail?: string;
}

const PACK = 100;
export const send = (method: string, path: string, body?: unknown) =>
  fetch(apiUrl(path), {
    method, headers: { ...authHeaders(), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60_000),
  });
/** An answer that means nobody is there: a proxy or tunnel without its server, or a relay without its owner. */
export const nobody = (r: Response) => [502, 504, 530].includes(r.status) || r.headers.get("x-ametone-offline") === "1";

/** Presses waiting for the server's own answer, by the change's id. */
const waiters = new Map<string, (a: Answer) => void>();
/** What went out since `takeSent`: changes that only this device showed until now, and how many were refused. */
const sent = { late: 0, refused: 0 };

/** The server's answer for a change just kept; "kept" when the server is there and could not take it now; null when it
 *  did not answer. The change waits in both. */
export async function sendAndWait(id: string): Promise<Answer | "kept" | null> {
  let got: Answer | null = null;
  waiters.set(id, (a) => (got = a));
  const r = await sendWaiting();
  waiters.delete(id);
  if (got || r === "away") return got;
  if (r === "signed-out") return { status: 401, detail: "Please sign in." };
  const w = await who();
  if (w && (await queued(w.key)).some((o) => o.id === id)) return "kept";
  return { status: 200 }; // another tab sent it: done, without its answer
}

/** Changes sent late since the last call: the lists need the server's whole answer once. `refused`: not taken. */
export function takeSent() {
  const was = { ...sent };
  sent.late = sent.refused = 0;
  return was;
}

async function pass(): Promise<Outcome> {
  const w = await who();
  if (!w) return "done";
  const failed = new Set<string>(); // the server could not make these now: not again in this round
  for (;;) {
    const ops = await queued(w.key);
    let packs = join(ops).filter((p) => !failed.has(p.change.id));
    if (!packs.length) return failed.size ? "some" : "done";
    if (!w.packs) return sendOld(ops, sent);
    if (!w.all) {
      // A server without feature "changes-all": the other changes of one's own go as plain requests, in their place.
      const i = packs.findIndex(isRequest);
      if (i === 0) {
        const r = await sendOld(packs[0]!.covers, sent);
        if (r !== "done") return r;
        continue;
      }
      if (i > 0) packs = packs.slice(0, i);
    }
    packs = packs.slice(0, PACK);
    const reply = packs.some((p) => p.covers.some((o) => waiters.has(o.id!)));
    const r = await send("POST", "/changes", { now: new Date().toISOString(), reply, changes: packs.map((p) => p.change) }).catch(() => null);
    if (!r || nobody(r)) return "away";
    if (r.status === 401) {
      window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
      return "signed-out";
    }
    if (r.status === 404 || r.status === 405) {
      noPacks(); // set back to a version without packages
      return sendOld(ops, sent);
    }
    const results = r.ok ? ((await r.json().catch(() => null)) as { results: (Answer & { id: string })[] } | null)?.results : null;
    if (!results) return "some";
    const by = new Map(results.map((x) => [x.id, x]));
    for (const p of packs) {
      const a = by.get(p.change.id);
      const pressed = p.covers.filter((o) => waiters.has(o.id!));
      pressed.forEach((o) => waiters.get(o.id!)!(a ?? { status: 500 }));
      // A press that got its answer is over, also when it was a refusal: the page has said so.
      if ((!a || a.status >= 500) && !pressed.length) {
        failed.add(p.change.id);
        continue;
      }
      if (!pressed.length) {
        sent.late++;
        if (a!.status >= 400 && a!.status !== 404) sent.refused++; // 404: it was deleted meanwhile, nothing to change
      }
      for (const o of p.covers) await dequeue(o.n!);
    }
  }
}

const locked = (): Promise<Outcome> => (navigator.locks ? navigator.locks.request("ametone-changes", pass) as Promise<Outcome> : pass());

let running: Promise<Outcome> | null = null;
let again = false;

/** Send all that waits. Called while it runs, it goes round once more for what was added meanwhile. */
export function sendWaiting(): Promise<Outcome> {
  again = true;
  running ??= (async () => {
    let r: Outcome = "done";
    try {
      while (again) {
        again = false;
        r = await locked();
        if (r === "away" || r === "signed-out") again = false;
      }
      return r;
    } finally {
      running = null;
    }
  })();
  return running;
}
