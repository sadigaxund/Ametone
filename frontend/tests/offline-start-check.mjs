// OFF: a start while the server is away: the tracks kept on this device are known at once, playable, with their picture.
// Usage: VITE_CLIENT=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/offline-start-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node offline-start-check.mjs <client build>"); process.exit(2); }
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
const be = await startBackend("offline-start");
process.on("uncaughtException", async (e) => { console.error(e); await be.stop(); process.exit(1); });
/** The way to the server: `up`, `gone` (refused at once), `silent` (no answer). */
let way = "up";
const port = new URL(be.base).port;
const srv = http.createServer((q, r) => {
  if (way === "gone") return q.socket.destroy();
  if (way === "silent") return;
  const up = http.request({ host: "127.0.0.1", port, path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${port}` } }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
  up.on("error", () => r.destroy());
  q.pipe(up);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const SERVER = `http://127.0.0.1:${srv.address().port}`;
const mp3 = path.join(be.dir, "a.mp3");
tone(mp3, 20, 220);
for (const [i, t] of ["Charlie", "Bravo", "Alpha"].entries()) await be.upload({ id: `off${i}`, title: t, audio: mp3 });

const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript((base) => {
  localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", mediaKey: "" }));
  localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
  if (!localStorage.getItem("ametone.offline.v1")) localStorage.setItem("ametone.offline.v1", JSON.stringify({ autoCopies: true, autoCopiesChosen: true, downloadOn: "any" }));
}, SERVER);
const stored = (p) => p.evaluate(async () => {
  try {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("tracks");
    let n = 0;
    for await (const [name] of d.entries()) if (name.endsWith(".ok")) n++;
    return n;
  } catch { return 0; }
});
const rows = (p) => p.evaluate(() => [...document.querySelectorAll("[data-pick-index] [data-row-main]")].map((e) => e.getAttribute("aria-disabled") !== "true"));
const until = async (fn, ms) => { const t0 = Date.now(); for (; Date.now() - t0 < ms; await sleep(100)) if (await fn()) return Date.now() - t0; return -1; };
const open = async () => { const p = await ctx.newPage(); await p.goto(`${SITE}/#/library/all`); await p.locator("[data-pick-index]").first().waitFor({ timeout: 15000 }); return p; };

const first = await open();
check((await until(async () => (await stored(first)) === 3, 40000)) >= 0, "with the server: every track is copied to the device");
await sleep(6500); // their pictures follow
await first.close();
for (const how of ["gone", "silent"]) {
  way = how;
  const p = await open();
  // Greyed only once the server counts as away (0.8 to 3 s): it must never come to that for a track that is here.
  let grey = 0;
  for (let i = 0; i < 60; i++) { if ((await rows(p)).some((ok) => !ok)) grey++; await sleep(100); }
  check((await rows(p)).every(Boolean), `server ${how}, a new start: the tracks on this device are not greyed`);
  check(grey === 0, `and never were (${grey} of 60 looks)`);
  const marks = await p.evaluate(() => [...document.querySelectorAll("[data-pick-index] [data-row-main]")].map((e) => e.getAttribute("title") ?? "").filter((t) => /Kept offline/.test(t)).length);
  check(marks === 3, `they carry the mark of a copy (${marks} of 3)`);
  await p.locator("[data-row-main]").filter({ hasText: "Bravo" }).first().click();
  check((await until(() => p.evaluate(() => /Pause/.test([...document.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")).join())), 500)) >= 0, "and one plays within half a second");
  await p.close();
}
way = "up";
await browser.close();
finish(async () => { srv.closeAllConnections(); srv.close(); site.close(); await be.stop(); });
