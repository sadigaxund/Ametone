// PLY-48 in the phone's own library: the app ended and opened again has its whole list. A stand-in replaces the Android plugin.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/restart-list-phone-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, reporter, sleep, tone } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node restart-list-phone-check.mjs <app build>"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const mp3 = path.join(os.tmpdir(), "ametone-guard-phone-restart.mp3");
tone(mp3, 180, 220);
const audio = fs.readFileSync(mp3);
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : decodeURIComponent(p));
  if (p.startsWith("/file/")) {
    const [a, b] = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? "bytes=0-").slice(1);
    const end = b ? Number(b) : audio.length - 1;
    r.writeHead(206, { "content-type": "audio/mpeg", "accept-ranges": "bytes", "content-range": `bytes ${a}-${end}/${audio.length}` });
    return r.end(audio.subarray(Number(a), end + 1));
  }
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${site.address().port}`;
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const file = (rel, title) => ({ uri: `/file/${rel}`, rel, name: rel, title, artist: "Tester", album: "", size: 1000 + title.length, modified: 1_700_000_000_000, duration: 180 });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((files) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    globalThis.Capacitor = { convertFileSrc: (u) => u, isNativePlatform: () => true, Plugins: { AmetoneLibrary: {
      pickFolder: async () => ({ uri: "content://f", name: "Music", kept: true }),
      access: async () => ({ read: true, write: true }),
      scan: async () => ({ files }),
      forget: async () => {},
    } } };
  }, [file("a.mp3", "Alpha"), file("b.mp3", "Bravo"), file("c.mp3", "Charlie")]);
  let p = await ctx.newPage();
  await p.goto(`${base}/#/settings`);
  await p.getByRole("button", { name: "Choose Folder" }).first().click();
  await sleep(1200);
  const panel = () => p.locator("[data-np-panel]");
  const title = async () => (await panel().innerText()).split("\n").find((x) => /^(Alpha|Bravo|Charlie)$/.test(x));
  const press = async (n) => { await panel().getByRole("button", { name: n, exact: true }).click(); await sleep(1200); };
  const open = async () => { await p.goto(`${base}/#/library/all`); await p.reload(); await p.getByText("Alpha", { exact: true }).first().waitFor(); await sleep(1500); };
  await open();
  const rows = (await p.locator("main").innerText()).split("\n").filter((x) => /^(Alpha|Bravo|Charlie)$/.test(x));
  await p.getByText(rows[0], { exact: true }).first().click();
  await sleep(1500);
  await press("Next");
  check((await title()) === rows[1], `before: Next plays ${rows[1]}`);
  await sleep(4000);
  await p.close();
  p = await ctx.newPage();
  await open();
  check((await title()) === rows[1], "opened again: the same track");
  await press("Next");
  check((await title()) === rows[2], "Next plays the next one");
  await press("Previous");
  await press("Previous");
  check((await title()) === rows[0], "Previous goes back to the first");
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
  fs.rmSync(mp3, { force: true });
  site.close();
}
finish();
