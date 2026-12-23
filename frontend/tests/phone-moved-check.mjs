// LIB-59 and LIB-60 on the phone: files moved, renamed, changed or deleted outside the app. A stand-in replaces the
// Android plugin.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/phone-moved-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node phone-moved-check.mjs <app build>"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : decodeURIComponent(p));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ args: ["--mute-audio"] });
const file = (rel, title, size, modified, more = {}) => ({ uri: `content://f/${rel}`, rel, name: rel.split("/").pop(), title, artist: "Tester", album: "", size, modified, duration: 180, ...more });
let be;
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const files = () => JSON.parse(localStorage.getItem("test.files") || "[]");
    globalThis.Capacitor = { convertFileSrc: (u) => u, isNativePlatform: () => true, Plugins: { AmetoneLibrary: {
      pickFolder: async () => ({ uri: "content://f", name: "Music", kept: true }),
      access: async () => ({ read: true, write: true }),
      scan: async ({ known }) => {
        const had = new Set((known ?? []).map((k) => k.split("\t").slice(0, 3).join("\t")));
        return { files: files().map((f) => (had.has([f.uri, f.size, f.modified].join("\t")) ? { uri: f.uri, rel: f.rel, name: f.name, size: f.size, modified: f.modified, same: true } : f)) };
      },
      forget: async () => {},
    } } };
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.setDefaultTimeout(10000);
  const t0 = 1_700_000_000_000;
  const start = [file("a.mp3", "Moves", 1000, t0), file("b.mp3", "Renames", 1100, t0 + 5000), file("c.mp3", "Changes", 1200, t0 + 9000), file("d.mp3", "Goes", 1300, t0 + 20000), file("e.mp3", "Stays", 1400, t0 + 30000)];
  const put = (list) => p.evaluate((l) => localStorage.setItem("test.files", JSON.stringify(l)), list);
  await p.goto(`http://127.0.0.1:${site.address().port}/#/settings`);
  await put(start);
  await p.getByRole("button", { name: "Choose Folder" }).first().click();
  await sleep(1200);
  await p.keyboard.press("Escape");
  const doc = async () => (await p.evaluate(() => new Promise((ok) => {
    const all = [];
    void indexedDB.databases().then((dbs) => {
      let n = dbs.length;
      for (const { name } of dbs) {
        const r = indexedDB.open(name);
        r.onsuccess = () => {
          const d = r.result, stores = [...d.objectStoreNames];
          if (!stores.length) { d.close(); if (!--n) ok(all); return; }
          const tx = d.transaction(stores);
          for (const s of stores) tx.objectStore(s).getAll().onsuccess = (e) => all.push(...e.target.result);
          tx.oncomplete = () => { d.close(); if (!--n) ok(all); };
        };
      }
    });
  }))).find((x) => x && Array.isArray(x.tracks));
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 250) { if (await fn()) return true; await sleep(250); } return false; };
  check(await until(async () => (await doc())?.tracks.length === 5), "five tracks in the phone's library");
  await p.goto(`http://127.0.0.1:${site.address().port}/#/settings`);
  check(await until(() => p.getByText("5 tracks · 1 MB", { exact: true }).isVisible()), "Settings says how many tracks and how much space");
  const first = Object.fromEntries((await doc()).tracks.map((t) => [t.tags.title, t]));

  await p.goto(`http://127.0.0.1:${site.address().port}/#/library`);
  await p.reload();
  const row = (name) => p.getByRole("button", { name: `More actions for ${name}` });
  for (const n of ["Moves", "Renames", "Changes", "Goes"]) await p.getByRole("button", { name: new RegExp(`^Favorite ${n}`) }).first().click();
  await sleep(1500);
  // a.mp3 into a folder, b.mp3 another name, c.mp3 changed and moved, d.mp3 gone, and a new a.mp3 in a's old place.
  await put([
    file("Rock/a.mp3", "Moves", 1000, t0), file("my name.mp3", "Renames", 1100, t0 + 5000), file("Rock/c2.mp3", "Changes", 1290, t0 + 99000, { album: "From Outside" }),
    start[4], file("a.mp3", "Newcomer", 5000, t0 + 70000),
  ]);
  await p.evaluate(() => { location.hash = "#/settings"; });
  await p.getByRole("button", { name: "Rescan" }).click();
  await until(async () => (await doc()).tracks.length === 6);
  const now = Object.fromEntries((await doc()).tracks.map((t) => [t.tags.title, t]));
  const same = (n) => now[n]?.id === first[n].id && now[n].track_id === first[n].track_id && now[n].favorite;
  check(same("Moves") && now.Moves.rel === "Rock/a.mp3", `a moved file keeps its track and Favorite`);
  check(same("Renames") && now.Renames.rel === "my name.mp3", "a renamed one too");
  check(same("Changes") && now.Changes.rel === "Rock/c2.mp3" && now.Changes.tags.album === "From Outside", "changed and moved: known by title, artist and length");
  check(same("Goes") && now.Goes.missing === true, "a deleted one stays, marked");
  check(!!now.Newcomer && now.Newcomer.track_id !== now.Moves.track_id, "a new file in an old place is a track of its own");
  await p.evaluate(() => { location.hash = "#/library"; });
  const mark = p.getByRole("button", { name: /^File not found\. Last seen at d\.mp3/ });
  check(await until(() => mark.count()), "the list shows the mark");
  await row("Goes").click();
  await p.getByRole("button", { name: "Look Again", exact: true }).click();
  check(await until(() => p.getByText("The file is still not found").count()), "Look Again reads the folder");
  await put([file("Rock/a.mp3", "Moves", 1000, t0), file("my name.mp3", "Renames", 1100, t0 + 5000), start[4], start[3]]);
  await row("Goes").click();
  await p.getByRole("button", { name: "Look Again", exact: true }).click();
  check(await until(async () => await mark.count() === 0), "and finds the one that is back");
  await row("Changes").click();
  await p.getByRole("button", { name: "Remove", exact: true }).click();
  await p.getByRole("alertdialog").or(p.getByRole("dialog")).getByRole("button", { name: "Remove" }).click();
  check(await until(async () => !(await doc()).tracks.some((t) => t.tags.title === "Changes") && !((await doc()).trash ?? []).length), "Remove takes a lost one out for good");
  // IMP-06, LIB-64: a file without a title is called by its name, and a track moved to Unresolved comes back with Resolve.
  await put([file("Rock/a.mp3", "Moves", 1000, t0), start[4], file("Rock/Some Band - Live (1999).mp3", "", 7000, t0 + 90000, { artist: "" })]);
  await p.evaluate(() => { location.hash = "#/settings"; });
  await p.getByRole("button", { name: "Rescan" }).click();
  const named = async () => (await doc()).tracks.find((t) => t.tags.title === "Some Band - Live (1999)");
  check(await until(named) && !(await named()).tags.artists.length, "a file without a title gets its whole name");
  await p.evaluate(() => { location.hash = "#/library"; });
  await row("Some Band - Live (1999)").click();
  await p.getByRole("button", { name: "Move to Unresolved", exact: true }).click();
  check(await until(async () => (await named())?.aside === true && await row("Some Band - Live (1999)").count() === 0), "Move to Unresolved takes it out of the library");
  await p.evaluate(() => { location.hash = "#/library/unresolved"; });
  await row("Some Band - Live (1999)").click();
  await p.getByRole("button", { name: "Resolve", exact: true }).click();
  check(await until(async () => !(await named()).aside && await row("Some Band - Live (1999)").count() === 0), "Resolve takes it back");
  // The Music Folder's Size card, without and beside a server, is what Settings says.
  const card = () => p.evaluate(() => [...document.querySelectorAll("header[data-pane=header] *")].filter((e) => !e.children.length).map((e) => e.textContent.trim()).join("|"));
  await put([file("Rock/a.mp3", "Moves", 30 * 1024 ** 2, t0 + 1), file("e.mp3", "Stays", 12 * 1024 ** 2, t0 + 2)]);
  await p.evaluate(() => { location.hash = "#/settings"; });
  await p.getByRole("button", { name: "Rescan" }).click();
  check(await until(() => p.getByText("6 tracks · 42 MB", { exact: true }).isVisible()), "Settings counts the folder's space");
  const hash = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(36).padStart(7, "0");
  };
  const key = hash((await doc()).folders[0].uri);
  be = await startBackend("folder-size");
  const mp3 = path.join(be.dir, "s.mp3");
  tone(mp3, 5);
  await be.upload({ id: "srv1", title: "On Server", audio: mp3 });
  for (const server of [false, true]) {
    if (server) await p.evaluate((base) => localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", mediaKey: "" })), be.base);
    await p.goto(`http://127.0.0.1:${site.address().port}/#/library/folder/${key}`);
    await p.reload();
    const want = server ? /On the Server\|0 \/ 6\|Size\|42 MB/ : /Length\|[^|]+\|Size\|42 MB/;
    check(await until(async () => want.test(await card())), `the Music Folder's list ${server ? "beside a server" : "without a server"} has the same size (${await card()})`);
  }
  check(errors.length === 0, `no page errors ${errors.join(" ").slice(0, 200)}`);
} catch (e) {
  check(false, String(e).slice(0, 600));
} finally {
  await be?.stop();
  await browser.close();
  site.close();
}
finish();
