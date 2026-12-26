// SRV-40: changes made while the server is away reach it once, through restarts, sign-outs, lost answers, an older server
// and a long queue.
// Usage: VITE_CLIENT=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/waiting-changes-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node waiting-changes-check.mjs <client build>"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : decodeURIComponent(p));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const SITE = `http://127.0.0.1:${site.address().port}`;

/** The way to the server: `up`, `old` (hides the new route, as 2026.12.8), `lose` (the server gets /changes, its answer
 *  is lost), `broken` (/changes answers 500). */
async function way(be) {
  const s = { up: true, old: false, lose: false, broken: false, seen: [] };
  const port = new URL(be.base).port;
  const srv = http.createServer((q, r) => {
    if (!s.up) return q.socket.destroy();
    const p = q.url.split("?")[0];
    if (!["GET", "OPTIONS"].includes(q.method)) s.seen.push(`${q.method} ${p}`);
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (p === "/changes" && q.method === "POST" && (s.old || s.broken)) { q.resume(); r.writeHead(s.old ? 404 : 500, cors); return r.end("{}"); }
    const up = http.request({ host: "127.0.0.1", port, path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${port}` } }, (a) => {
      if (p === "/changes" && q.method === "POST" && s.lose) { a.resume(); a.on("end", () => { s.up = false; q.socket.destroy(); }); return; }
      if (p === "/config" && s.old) {
        let t = "";
        a.on("data", (d) => (t += d)).on("end", () => {
          const c = JSON.parse(t);
          c.features = c.features.filter((f) => f !== "changes");
          const h = { ...a.headers }; delete h["content-length"];
          r.writeHead(a.statusCode, h); r.end(JSON.stringify(c));
        });
        return;
      }
      r.writeHead(a.statusCode, a.headers); a.pipe(r);
    });
    up.on("error", () => r.destroy());
    q.pipe(up);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  s.base = `http://127.0.0.1:${srv.address().port}`;
  s.close = () => { srv.closeAllConnections(); srv.close(); };
  return s;
}

const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 200) { if (await fn()) return true; await sleep(200); } return false; };
const queue = (p) => p.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open("ametone-away", 1);
  r.onsuccess = () => { const g = r.result.transaction("queue").objectStore("queue").getAll(); g.onsuccess = () => { r.result.close(); ok(g.result); }; };
}));
/** Put changes into the queue as the app keeps them, for the same server and account as the ones there. */
const put = (p, ops) => p.evaluate((list) => new Promise((ok) => {
  const r = indexedDB.open("ametone-away", 1);
  r.onsuccess = () => {
    const t = r.result.transaction("queue", "readwrite"), q = t.objectStore("queue"), g = q.getAll();
    g.onsuccess = () => list.forEach((o) => q.add({ scope: g.result[0].scope, ...o }));
    t.oncomplete = () => { r.result.close(); ok(); };
  };
}), ops);

/** A server with three songs; `admin`: with accounts, this one made first (its sign-in is in `be.admin`). */
async function library(label, admin) {
  const be = await startBackend(label, admin ? { AMETONE_AUTH: "", AMETONE_SETUP_CODE: "TEST2345" } : {});
  if (admin) be.admin = await be.api("POST", "/auth/setup", { name: admin, password: `${admin}-pass-1`, app: true, code: "TEST-2345" });
  const n = 3;
  for (let i = 0; i < n; i++) {
    const f = path.join(os.tmpdir(), `ametone-guard-${label}-${i}.mp3`);
    tone(f, 8, 300 + 60 * i);
    await be.upload({ id: `${label}vid${i}`, title: `Song ${i}`, audio: f, token: be.admin?.token });
    fs.rmSync(f);
  }
  return be;
}

const browser = await chromium.launch({ args: ["--mute-audio"] });
async function device(base, link = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(([b, l]) => {
    if (!localStorage.getItem("ametone.server")) localStorage.setItem("ametone.server", JSON.stringify({ base: b, token: "", mediaKey: "", addresses: [b], ...l }));
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.shared", "off");
  }, [base, link]);
  const open = async () => {
    const p = await ctx.newPage();
    await p.goto(`${SITE}/#/library`);
    await p.getByText("Song 0", { exact: true }).first().waitFor({ timeout: 20000 }).catch(() => {});
    await sleep(700);
    return p;
  };
  return { ctx, open };
}
const heart = (p, t) => p.getByRole("button", { name: new RegExp(`^(Unf|F)avorite ${t}`) }).first().click();
const away = (p) => p.locator("[data-top-pill=library]").waitFor({ timeout: 20000 });

try {
  // ------------------------------------------------------------------ no accounts
  let be = await library("wait");
  let net = await way(be);
  const item = async (t) => (await be.items()).find((x) => x.title === t);
  let d = await device(net.base), p = await d.open();

  await heart(p, "Song 0");
  check(await until(async () => !!(await item("Song 0")).favorite), "a Favorite with the server there arrives at once");
  check((await queue(p)).length === 0 && net.seen.includes("POST /changes"), "and nothing is left waiting");

  net.up = false;
  await heart(p, "Song 1");
  await away(p);
  await heart(p, "Song 2");
  check(await until(async () => (await queue(p)).length === 2), "two Favorites wait while the server is away");
  await p.locator("[data-top-pill=library] button").first().click();
  check(await p.getByText("2 Changes Waiting").isVisible(), "the pill's details count them");
  await p.keyboard.press("Escape");
  await sleep(600);
  await p.close();
  net.up = true;
  net.seen.length = 0;
  p = await d.open();
  check(await until(async () => !!(await item("Song 1")).favorite && !!(await item("Song 2")).favorite), "closed and opened again with the server back: both arrive");
  check(await until(async () => (await queue(p)).length === 0), "and nothing is left waiting");
  check(net.seen.filter((x) => x === "POST /changes").length === 1, `in one package (${net.seen.filter((x) => x === "POST /changes").length})`);

  // The answer is lost after the server took a play: it counts once.
  const one = await item("Song 1");
  net.lose = true;
  await heart(p, "Song 1"); // the server takes it, then the line drops
  await away(p);
  check(!(await item("Song 1")).favorite && (await queue(p)).length === 1, "a change whose answer was lost still waits here");
  const at = new Date().toISOString();
  const plays = Array.from({ length: 230 }, (_, i) => ({ id: `play-${i}`, at, method: "POST", path: `/library/${one.id}/played`, tid: one.track_id }));
  const edit = (i, title, year, was, wasYear) => ({ id: `edit-${i}`, at, method: "PATCH", path: `/library/${one.id}`, tid: one.track_id,
    body: { title, year, base: { title: was, year: wasYear, artists: one.artists, albums: one.albums, genres: one.genres, subtitle: "", custom_tags: [] } } });
  await put(p, [...plays, plays[0] && { ...plays[0] }, edit(1, "Song 1a", null, "Song 1", null), edit(2, "Song 1b", null, "Song 1a", null), edit(3, "Song 1b", "1999", "Song 1b", null)]);
  net.lose = false;
  net.up = true;
  net.seen.length = 0;
  check(await until(async () => (await queue(p)).length === 0, 30000), "a long queue goes out when the server is back");
  const after = (await be.items()).find((x) => x.track_id === one.track_id);
  check(after.play_count === one.play_count + 230, `230 plays, one of them sent twice, count as 230 (${after.play_count - one.play_count})`);
  check(after.title === "Song 1b" && String(after.year) === "1999", `three edits end as the last one (${after.title}, ${after.year})`);
  check(!after.favorite, "the Favorite whose answer was lost is as pressed");
  const packs = net.seen.filter((x) => x === "POST /changes").length;
  check(packs === 3 && net.seen.every((x) => !/\/(played|favorite)$/.test(x)), `in 3 packages instead of 235 requests (${packs})`);
  check(await until(() => p.getByText("Song 1b", { exact: true }).first().isVisible()), "the page shows the edited title");

  // Someone changed the same title later on the server: theirs stays, and the page shows it.
  net.up = false;
  await heart(p, "Song 0");
  await away(p);
  const now1 = (await be.items()).find((x) => x.track_id === one.track_id);
  await put(p, [edit(4, "Mine Earlier", "1999", now1.title, "1999")]);
  await sleep(300);
  await be.api("PATCH", `/library/${one.id}`, { title: "Theirs Later" });
  net.up = true;
  check(await until(async () => (await queue(p)).length === 0), "an edit that lost is not kept waiting");
  check(await until(() => p.getByText("Theirs Later", { exact: true }).first().isVisible()), "the later edit wins, here too");

  // A server that answers but cannot take them.
  await p.close();
  p = await d.ctx.newPage();
  await p.clock.install();
  net.up = false;
  await p.goto(`${SITE}/#/library`);
  for (let i = 0; i < 8; i++) { await p.clock.runFor(1000); await sleep(150); }
  await heart(p, "Song 2");
  for (let i = 0; i < 3; i++) { await p.clock.runFor(300); await sleep(150); }
  net.up = true;
  net.broken = true;
  for (let i = 0; i < 12; i++) { await p.clock.runFor(2000); await sleep(150); }
  check(!(await p.locator("[data-top-pill=changes]").count()), "nothing is said at first");
  for (let i = 0; i < 60; i++) { await p.clock.runFor(10000); await sleep(40); }
  check(await p.locator("[data-top-pill=changes]").getByText("1 Change Waiting").isVisible().catch(() => false), "after a few minutes the page says one change is not sent yet");
  if (process.env.SHOTS) { await p.screenshot({ path: `${process.env.SHOTS}/stuck-computer.png` }); await p.setViewportSize({ width: 390, height: 700 }); await p.clock.runFor(600); await sleep(400); await p.screenshot({ path: `${process.env.SHOTS}/stuck-phone.png` }); }
  await heart(p, "Song 0");
  for (let i = 0; i < 4; i++) { await p.clock.runFor(500); await sleep(100); }
  check((await queue(p)).length === 2, "another press meanwhile is kept too"); // (its time is off here: the page's clock runs faster than the server's)
  net.broken = false;
  for (let i = 0; i < 40; i++) { await p.clock.runFor(10000); await sleep(40); }
  check((await queue(p)).length === 0 && !(await p.locator("[data-top-pill=changes]").count()), "they go by themselves once the server can take them, and the line goes too");
  await d.ctx.close();

  // ------------------------------------------------------------------ an older server
  d = await device(net.base);
  net.old = true;
  p = await d.open();
  net.up = false;
  const was2 = !!(await item("Song 2")).favorite;
  await heart(p, "Song 2");
  await away(p);
  await p.close();
  net.up = true;
  net.seen.length = 0;
  p = await d.open();
  check(await until(async () => !!(await item("Song 2")).favorite !== was2), "a server from before gets them too, after closing the app");
  check(net.seen.some((x) => /favorite$/.test(x)) && (await until(async () => (await queue(p)).length === 0)), "in its own way, and nothing is left");
  await d.ctx.close();
  net.close();
  await be.stop();

  // ------------------------------------------------------------------ accounts
  be = await library("acct", "owner");
  net = await way(be);
  const call = async (m, u, body, token) => {
    const r = await fetch(be.base + u, { method: m, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
    return r.json().catch(() => ({}));
  };
  const admin = be.admin;
  await call("POST", "/auth/users", { name: "lisa", password: "lisa-pass-1" }, admin.token);
  const login = (name) => call("POST", "/auth/login", { name, password: `${name}-pass-1`, app: true });
  const lisa = await login("lisa");
  const favs = async (token) => (await call("GET", "/library", undefined, token)).items.filter((x) => x.favorite).map((x) => x.title).join();
  d = await device(net.base, { token: lisa.token, mediaKey: lisa.media_key ?? "" });
  p = await d.open();
  net.up = false;
  await heart(p, "Song 0");
  await away(p);
  await sleep(500);
  // Signed out and in again: another token for the same person.
  const again = await login("lisa");
  await p.evaluate((t) => { const l = JSON.parse(localStorage.getItem("ametone.server")); localStorage.setItem("ametone.server", JSON.stringify({ ...l, token: t })); }, again.token);
  await p.close();
  net.up = true;
  p = await d.open();
  check(await until(async () => (await favs(again.token)) === "Song 0"), "signed out and in again: the change arrives");
  check((await favs(admin.token)) === "", "and only in that person's account");

  // Another person signs in on this device: the first one's changes stay theirs.
  net.up = false;
  await heart(p, "Song 1");
  await away(p);
  await sleep(500);
  await p.evaluate((t) => { const l = JSON.parse(localStorage.getItem("ametone.server")); localStorage.setItem("ametone.server", JSON.stringify({ ...l, token: t })); }, admin.token);
  await p.close();
  net.up = true;
  p = await d.open();
  await sleep(3000);
  check((await favs(admin.token)) === "" && (await queue(p)).length === 1, "another person on this device does not send them as their own");

  // The sign-in ended meanwhile: it waits for a new one.
  const ended = await login("lisa");
  await p.evaluate((t) => { const l = JSON.parse(localStorage.getItem("ametone.server")); localStorage.setItem("ametone.server", JSON.stringify({ ...l, token: t })); }, ended.token);
  await p.close();
  p = await d.open();
  check(await until(async () => (await favs(again.token)) === "Song 0,Song 1" || (await favs(again.token)) === "Song 1,Song 0"), "back with the first person: it goes out");
  net.up = false;
  await heart(p, "Song 2");
  await away(p);
  await sleep(500);
  await call("POST", "/auth/logout", {}, ended.token);
  net.up = true;
  check(await until(() => p.getByRole("button", { name: /^(Sign In|Connect)$/i }).isVisible(), 25000), "an ended sign-in asks to sign in again");
  check((await queue(p)).length === 1, "and the change still waits");
  await p.getByRole("textbox", { name: "Username" }).fill("lisa");
  await p.locator("input[type=password]").fill("lisa-pass-1");
  await p.getByRole("button", { name: /^(Sign In|Connect)$/i }).click();
  check(await until(async () => (await favs(again.token)).includes("Song 2"), 20000), "after signing in it arrives");
  await d.ctx.close();
  net.close();
  await be.stop();

  // ------------------------------------------------------------------ every other change of one's own (kind "request")
  be = await library("all");
  net = await way(be);
  d = await device(net.base);
  p = await d.open();
  const newList = async (name) => {
    await p.getByRole("button", { name: "New Playlist" }).click();
    await p.getByRole("textbox", { name: "Name" }).fill(name);
    await p.getByRole("button", { name: "Create" }).click();
    await sleep(600);
    await home();
  };
  const home = async () => { await p.evaluate(() => (location.hash = "#/library/all")); await sleep(700); };
  const menu = async (name, item) => {
    await p.getByRole("button", { name }).first().click();
    await p.getByRole("menuitem", { name: item }).click();
    await sleep(500);
  };
  net.seen.length = 0;
  await newList("Here List");
  const lists = async () => (await be.api("GET", "/playlists")).items;
  check(await until(async () => (await lists()).some((x) => x.name === "Here List")) && net.seen.includes("POST /changes"), "with the server there, a new playlist arrives at once, in a package");
  net.up = false;
  await heart(p, "Song 0");
  await away(p);
  await newList("Away List");
  check(await p.getByText("Away List").first().isVisible(), "away: a new playlist shows at once");
  await p.getByRole("button", { name: "More actions for Song 1" }).first().click();
  await p.getByRole("menuitem", { name: "Add To", exact: true }).click();
  await p.getByRole("menuitem", { name: "Away List" }).click();
  await sleep(500);
  await home();
  await menu("Actions for playlist Away List", /^Edit/);
  await p.getByRole("textbox", { name: "Name" }).fill("Away Renamed");
  await p.getByRole("button", { name: "Save" }).click();
  await sleep(500);
  await home();
  await menu("More actions for Song 2", "More");
  await p.getByRole("menuitem", { name: "Move to Unresolved" }).click();
  await menu("More actions for Song 0", "Delete");
  await p.getByRole("button", { name: "Move to Trash" }).click();
  await sleep(500);
  await p.goto(`${SITE}/#/library/browse/artist`);
  await sleep(1200);
  const card = p.locator("[data-flip]:visible").first();
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/wc-browse.png` });
  await card.hover();
  await card.getByRole("button", { name: /^Pin .* to Sidebar$/ }).click();
  await sleep(500);
  const waiting = (await queue(p)).length;
  check(waiting >= 6, `away: the playlist, its track, its name, Unresolved, Trash and the pin wait (${waiting})`);
  await p.close();
  net.up = true;
  p = await d.open();
  const byTitle = async (t) => (await be.items()).find((x) => x.title === t);
  check(await until(async () => (await lists()).some((x) => x.name === "Away Renamed"), 25000), "back: the new playlist arrives with its new name");
  const made = (await lists()).find((x) => x.name === "Away Renamed");
  const song1 = await byTitle("Song 1");
  check(made && (await be.api("GET", `/playlists/${made.id}`)).track_ids.includes(song1?.track_id), "with the track added to it while away");
  check(!(await byTitle("Song 0")) && (await be.api("GET", "/library/trash")).items.some((x) => x.title === "Song 0"), "the track moved to the Trash");
  check(!(await byTitle("Song 2")) || (await byTitle("Song 2")).unresolved, "the track moved to Unresolved");
  check((await be.api("GET", "/pins")).items.length === 1, "the pin");
  check(await until(async () => (await queue(p)).length === 0), "and nothing is left waiting");
  await d.ctx.close();
  net.close();
  await be.stop();

  // ------------------------------------------------------------------ the desktop app on a server (its own backend between)
  be = await library("desk");
  net = await way(be);
  const own = await startBackend("deskapp", { SAVE_DIRECTORY: undefined, REMOTE_URLS: net.base });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    window.ametoneDesktop = { getLibrary: async () => ({}), setIcon: () => {}, onUpdate: () => {} };
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.setupAsked", "1");
    localStorage.setItem("ametone.shared", "off");
  });
  const open = async () => { const q = await ctx.newPage(); await q.goto(`${own.base}/#/library`); await q.getByText("Song 0", { exact: true }).first().waitFor({ timeout: 20000 }); await sleep(1500); return q; };
  const fav = async (t) => !!(await be.items()).find((x) => x.title === t).favorite;
  p = await open();
  net.seen.length = 0;
  await heart(p, "Song 0");
  check(await until(() => fav("Song 0")), "desktop app: a Favorite with the server there arrives");
  check(net.seen.includes("POST /changes"), "desktop app: in a package");
  net.up = false;
  await heart(p, "Song 1");
  await away(p);
  await sleep(600);
  await p.close();
  net.up = true;
  await fetch(`${own.base}/remote/probe`, { method: "POST" });
  p = await open();
  check(await until(() => fav("Song 1"), 25000), "desktop app: closed and opened again, what waited arrives");
  await ctx.close();
  await own.stop();
  net.close();
  await be.stop();
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
  site.close();
}
finish();
