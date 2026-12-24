// Server away: a page at another address shows the remembered lists and lets changes wait until it answers again.
import { REMOTE_PAGE } from "@/app/appBuild";
import { applyChanges, type LibraryChanges, type LibraryList } from "../libraryChanges";
import { answeredOnce, ask, check, doubt, DOWN, inDoubt, noteAndSend, noteAnswer, noteFromMemory, RELAYED, relayed, seenBefore, START_WAIT, startCheck } from "./reach";
import { sendAndWait } from "./send";
import { enqueue, recall, remember } from "./store";
import { sendNow, useAway } from "./waiting";
import { who } from "./who";
import { AWAY_DETAIL, changeOf, pendingCount, writeAway, type Change } from "./writes";

export { SERVER_BACK_EVENT, takeWhole, useAway } from "./waiting";
export { answersLive, SERVER_FRESH_EVENT, setRelay, takeFresh } from "./reach";
/** Rows that cannot play now: the server is away, or (opening from memory) has not answered within 0.8 s. */
export const useUnreachable = () => useAway((s) => s.away || s.slow);
// Lists worth having while away (JSON reads); audio, covers and live streams are not.
const KEEP = /^\/(config|library(\/\d+|\/sizes)?|playlists(\/[^/]+)?|pins|fx-presets|facets(\/.*)?|stats|shares|suggestions|auth\/me)(\?.*)?$/;
/** Playback says at once that nothing answers: the player goes on by itself. */
const AT_ONCE = /^\/playback\//;

const answer = (v: { text: string }) => new Response(v.text, { status: 200, headers: { "content-type": "application/json", "x-ametone-away": "1" } });

/** Race a first request against the start's time limit (a server never seen before). */
const limited = (real: () => Promise<Response>) => Promise.race([
  real(),
  new Promise<never>((_, no) => setTimeout(() => no(new DOMException("The server did not answer in time", "TimeoutError")), START_WAIT)),
]);

/** The banner's Retry. */
export const retryServer = () => check();

/** Where an answer is remembered: the library list whole, whatever `since` asked. */
const memoryPath = (path: string) => (/^\/library\?since=/.test(path) ? "/library" : path);

/** Remember a GET's answer; a library changes answer is applied to the remembered whole list. */
async function keep(path: string, text: string) {
  if (memoryPath(path) !== path) {
    const part = JSON.parse(text) as LibraryChanges<{ id: number }>;
    const had = await recall("/library");
    const full = applyChanges(had ? (JSON.parse(had.text) as LibraryList<{ id: number }>) : undefined, part);
    if (!part.removed || had) await remember("/library", JSON.stringify(full));
    return;
  }
  await remember(path, text);
}

/** fetch() to the server for a page on another address: remembers lists, and answers from them while away. */
export async function remoteFetch(method: string, path: string, init: RequestInit, real: () => Promise<Response>): Promise<Response> {
  const relay = relayed();
  if (!REMOTE_PAGE && !(relay && RELAYED.test(path))) return real(); // /config too: setRelay notes it
  const m = method.toUpperCase();
  const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
  if (REMOTE_PAGE && !answeredOnce() && !useAway.getState().away) {
    if (await seenBefore()) {
      const seen = m === "GET" && KEEP.test(path) ? await recall(memoryPath(path)) : undefined;
      if (seen) {
        void startCheck();
        return answer(seen);
      }
      await startCheck(); // a list not remembered: wait for the one check
    } else if (/^\/config(\?|$)/.test(path)) {
      const r = await limited(real);
      if (r.ok) {
        noteAnswer();
        void r.clone().text().then((t) => remember(path, t)).catch(() => {}); // broken off half-way
        noteAndSend(r);
      }
      return r;
    }
  }
  if (useAway.getState().away) {
    if (m === "GET") {
      const v = KEEP.test(path) ? await recall(memoryPath(path)) : undefined;
      if (v) return answer(v);
      if (/^\/library\/\d+$/.test(path)) {
        // A track never opened before: its row in the remembered list will do.
        const lib = await recall("/library");
        const it = lib && (JSON.parse(lib.text) as { items: { id: number }[] }).items.find((x) => `/library/${x.id}` === path);
        if (it) return answer({ text: JSON.stringify({ ...it, effects: {} }) });
      }
      if (relay) return real(); // the desktop backend may have it stored
      return new Response(JSON.stringify({ detail: AWAY_DETAIL }), { status: 503, headers: { "content-type": "application/json" } });
    }
    const r = await writeAway(m, path, body);
    useAway.setState({ pending: await pendingCount() });
    return r;
  }
  if (inDoubt()) {
    const had = await remembered(m, path);
    if (had) return (noteFromMemory(), had);
  }
  if (m !== "GET" && (body as { thumbnail_base64?: unknown } | undefined)?.thumbnail_base64 === undefined) {
    const w = await who();
    const c = w?.packs ? await changeOf(m, path, body, !!w.all) : null;
    if (c && (await enqueue(w!.key, c.op).then(() => true, () => false))) return press(c);
  }
  try {
    const r = await real();
    if (m === "GET" && r.ok && /^\/config(\?|$)/.test(path)) noteAndSend(r); // after a sign-in, say
    if (relay && r.headers.get("x-ametone-offline") === "1" && (await recall("/config"))) {
      if (m !== "GET") return (await doubt(), remoteFetch(method, path, init, real)); // it never left this computer
      void doubt();
      noteFromMemory();
      return r;
    }
    if (m === "GET" && r.ok && KEEP.test(path) && (r.headers.get("content-type") ?? "").includes("json")) void r.clone().text().then((t) => keep(path, t)).catch(() => {});
    if (DOWN.has(r.status) && (await recall("/config"))) {
      const server = await ask();
      if (server === "there") return (await remembered(m, path)) ?? r;
      return (server === "gone" && (await inDoubtAnswer(m, path, () => r))) || remoteFetch(method, path, init, real);
    }
    return r;
  } catch (e) {
    const gone = e instanceof TypeError || (e instanceof DOMException && e.name === "TimeoutError");
    // Away only after this server was seen once (its lists are here); a first connection fails as an error.
    if (!gone || !(await recall("/config"))) throw e;
    const server = await ask();
    if (server === "there") {
      const had = await remembered(m, path);
      if (had) return had;
      throw e;
    }
    return (server === "gone" && (await inDoubtAnswer(m, path, () => { throw e; }))) || remoteFetch(method, path, init, real);
  }
}

/** Nothing answers: a list comes from memory at once, anything else waits until the server answers or counts as away.
 *  Null: ask again. A change the server may have had already is not sent twice: it ends as `failed`. */
async function inDoubtAnswer(m: string, path: string, failed: () => Response): Promise<Response | null> {
  const there = doubt();
  if (AT_ONCE.test(path)) return failed();
  const had = await remembered(m, path);
  if (had) {
    noteFromMemory();
    return had;
  }
  return (await there) && m !== "GET" ? failed() : null;
}

/** A list as it was last seen, when the server is there and only this request failed. */
async function remembered(m: string, path: string) {
  const v = m === "GET" && KEEP.test(path) ? await recall(memoryPath(path)) : undefined;
  return v && answer(v);
}

/** A change made while the server is there: kept on the device first, then sent. Its answer is the server's; when the
 *  server does not answer it waits with the others, and the page goes on from the remembered lists. */
async function press(c: Change): Promise<Response> {
  let a = await sendAndWait(c.op.id!);
  const server = a ? "there" : await ask();
  if (server === "moved") a = await sendAndWait(c.op.id!);
  if (!a && server === "there") a = "kept";
  if (!a) {
    void doubt(); // it is sent as soon as the server answers
    return c.apply();
  }
  if (a === "kept") {
    void sendNow(); // again by itself, in a moment
    return c.apply();
  }
  if (a.status === 200) return c.apply(a.answer);
  return new Response(JSON.stringify({ detail: a.detail ?? "The server could not make this change." }), { status: a.status, headers: { "content-type": "application/json" } });
}
