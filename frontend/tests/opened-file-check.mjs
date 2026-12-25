// PLY-47 and IMP-73 in the Android app's page: an audio file opened with Ametone plays in the full player and nothing is kept,
// Import is in the heart's place; Import's player pauses off the screen. A stand-in replaces the Android plugins.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/opened-file-check.mjs <dir> [folder for screenshots]
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, reporter, sleep, tone } from "./guard-lib.mjs";

const dir = process.argv[2], shots = process.argv[3];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node opened-file-check.mjs <app build>"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-opened-"));
for (const [n, hz] of [["Some Band - Live", 300], ["Mine", 400], ["Third", 500]]) tone(path.join(tmp, `${n}.mp3`), 90, hz);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".mp3": "audio/mpeg" };
const site = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split("?")[0]);
  const f = p.startsWith("/_capacitor_content_/") ? path.join(tmp, path.basename(p)) : path.join(dir, p === "/" ? "index.html" : p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const size = fs.statSync(f).size, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? "");
  const from = m ? Number(m[1]) : 0, to = m && m[2] ? Number(m[2]) : size - 1;
  r.writeHead(m ? 206 : 200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "accept-ranges": "bytes", "content-length": to - from + 1, ...(m ? { "content-range": `bytes ${from}-${to}/${size}` } : {}) });
  fs.createReadStream(f, { start: from, end: to }).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${site.address().port}`;
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36" });
  const mine = fs.statSync(path.join(tmp, "Mine.mp3")).size;
  await ctx.addInitScript(({ base, mine }) => {
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
    const own = { uri: "content://tree/Mine.mp3", rel: "Mine.mp3", name: "Mine.mp3", title: "My Own", artist: "Tester", album: "", size: mine, modified: 1_700_000_000_000, duration: 90 };
    globalThis.Capacitor = { convertFileSrc: (u) => `${base}/_capacitor_content_/${u.split("://")[1]}`, isNativePlatform: () => true, Plugins: {
      AmetoneLibrary: {
        pickFolder: async () => ({ uri: "content://tree", name: "Music", kept: true }),
        access: async () => ({ read: true, write: true }),
        scan: async () => ({ files: [own] }),
        forget: async () => {},
        describeFile: async ({ uri }) => {
          const name = decodeURIComponent(uri.split("/").pop());
          return { uri, rel: name, name, title: null, artist: null, album: null, size: name === "Mine.mp3" ? mine : 12345, modified: Date.now(), duration: 90 };
        },
      },
      AmetoneLinks: { pending: async () => { const file = sessionStorage.getItem("test.file"); sessionStorage.removeItem("test.file"); return { url: null, file }; } },
    } };
  }, { base, mine });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.setDefaultTimeout(10000);
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 250) { if (await fn().catch(() => false)) return true; await sleep(250); } return false; };
  const sound = () => p.evaluate(() => window.__els.filter((e) => !e.paused && e.currentTime > 0).map((e) => decodeURIComponent(e.src.split("/").pop())));
  await p.goto(`${base}/#/settings`);
  await p.getByRole("button", { name: "Choose Folder" }).first().click();
  await sleep(1200);
  await p.evaluate(() => sessionStorage.setItem("test.file", "content://files/Some%20Band%20-%20Live.mp3"));
  await p.goto(`${base}/#/library`);
  await p.reload();
  const sheet = p.getByRole("dialog");
  check(await until(async () => (await sound())[0] === "Some Band - Live.mp3"), "the app opened with a file plays it");
  check(await until(() => sheet.getByText("Some Band - Live", { exact: true }).first().isVisible()), "in the full player, by its file name");
  check(await sheet.getByRole("button", { name: "Import", exact: true }).count() === 1 && await sheet.getByRole("button", { name: /^(Un)?[Ff]avorite$/ }).count() === 0, "Import is in the heart's place");
  if (shots) await p.screenshot({ path: path.join(shots, "opened-file.png") });
  await sleep(4000);
  check(await p.evaluate(() => !localStorage.getItem("ametone_resume")), "nothing is kept for the next start");
  await sheet.getByRole("button", { name: "Import", exact: true }).click();
  const title = p.getByRole("textbox", { name: "Title", exact: true });
  check(await until(async () => (await title.inputValue()) === "Some Band - Live") && /#\/import/.test(await p.evaluate(() => location.hash)), "Import opens it in the editor");

  const play = p.locator("main").getByRole("button", { name: "Play", exact: true }).first();
  await play.click();
  check(await until(async () => await p.evaluate(() => window.__els.length >= 3 && !window.__els.at(-1).paused && window.__els.at(-1).currentTime > 1)), "Import's player plays");
  check((await sound()).length === 1 && await p.evaluate(() => window.__els.slice(0, 2).every((e) => e.paused)), "and the library's player pauses");
  // The island is the open song's, so the library's player is started as a headset would.
  await p.evaluate(() => window.__els.slice(0, 2).find((e) => e.getAttribute("src")).play());
  await sleep(1000);
  check((await sound()).length === 1 && await p.evaluate(() => window.__els.at(-1).paused), "the other way round too: one player at a time");
  await play.click();
  await sleep(1500);
  const hide = (on) => p.evaluate((v) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, on);
  await hide(true);
  await sleep(400);
  const at = await p.evaluate(() => [window.__els.at(-1).paused, window.__els.at(-1).currentTime]);
  check(at[0] && at[1] > 1, `off the screen it pauses (${at[1].toFixed(1)} s)`);
  await hide(false);
  await sleep(800);
  const now = await p.evaluate(() => [window.__els.at(-1).paused, window.__els.at(-1).currentTime]);
  check(now[0] && Math.abs(now[1] - at[1]) < 0.1, "back on the screen it waits at its place");

  await p.evaluate(() => { location.hash = "#/settings"; });
  await sleep(600);
  check(await p.evaluate(() => window.ametoneOpenFile("content://downloads/Mine.mp3")) === true, "a running app takes a file");
  check(await until(async () => (await sound())[0] === "Mine.mp3"), "and plays it");
  check(await until(() => sheet.getByText("My Own", { exact: true }).first().isVisible()) && await sheet.getByRole("button", { name: "Favorite", exact: true }).count() === 1, "a file of the Music Folder plays as that track, with its heart");
  check(/#\/library/.test(await p.evaluate(() => location.hash)), "over the Library");
  await hide(true);
  await sleep(800);
  check((await sound())[0] === "Mine.mp3", "the library's player goes on off the screen");
  check(errors.length === 0, `no page errors ${errors.join(" ").slice(0, 200)}`);
} catch (e) {
  check(false, String(e).slice(0, 700));
} finally {
  await browser.close();
  site.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
finish();
