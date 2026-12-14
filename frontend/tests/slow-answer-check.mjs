// PHN-34 and IMP-75: a slow answer is not a server that is gone, and the preview's play waits, shows it and can be stopped.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/slow-answer-check.mjs <client build> [folder for screenshots]
// Build first: VITE_CLIENT=1 npx vite build --outDir <dir> --emptyOutDir
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const [dir, shots] = process.argv.slice(2);
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : p);
  if (!fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const srv = await startBackend("slow");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60, 220);
await srv.upload({ id: "s1", title: "Alpha", audio: mp3, original: mp3 });
const id = (await srv.items())[0].id;

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, serviceWorkers: "block" });
const p = await ctx.newPage();
await p.addInitScript((base) => {
  localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
  if (!localStorage.getItem("ametone.server")) localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", addresses: [base] }));
}, srv.base);
let slow = 0, slowList = 0;
await p.route(/\/preview\/info/, async (r) => { if (slow) await sleep(slow); await r.continue().catch(() => {}); });
await p.route(/\/playlists$/, async (r) => { if (slowList) await sleep(slowList); await r.continue().catch(() => {}); });
const banner = () => p.getByText(/Can.t Reach the Server/).isVisible().catch(() => false);
const failed = () => p.getByText("The preview could not play").isVisible().catch(() => false);
const button = (name) => p.getByRole("button", { name, exact: true });

await p.goto(`http://127.0.0.1:${site.address().port}/#/library/all`);
await p.getByText("Alpha", { exact: true }).first().waitFor();
await sleep(1500);
await p.evaluate((i) => { location.hash = `#/library/edit/${i}`; }, id);
await button("Play preview").waitFor();
await sleep(3500);

slow = 20000;
await button("Play preview").click();
await sleep(1000);
check(await button("Stop loading").isVisible(), "a slow start shows on the button");
if (shots) await p.screenshot({ path: path.join(shots, "preview-loading.png"), clip: { x: 0, y: 60, width: 1400, height: 320 } });
await button("Stop loading").click();
await sleep(400);
check(await button("Play preview").isVisible(), "a second press stops it");
await sleep(500);
await button("Play preview").click();
const t0 = Date.now();
let away = false, error = false;
while (Date.now() - t0 < 17000) { away ||= await banner(); error ||= await failed(); await sleep(400); }
check(!away, "after 17 s the app does not say the server is away");
check(!error && (await button("Stop loading").isVisible()), "and the preview still waits");
await button("Pause preview").waitFor({ timeout: 15000 }).catch(() => {});
check(await button("Pause preview").isVisible(), "then it plays");
await button("Pause preview").click();
slow = 0;

// A list that takes too long: the remembered one shows, and nothing is away.
slowList = 22000;
await p.evaluate(() => { location.hash = "#/settings"; });
await sleep(500);
await p.evaluate(() => { location.hash = "#/library/all"; });
const t1 = Date.now();
away = false;
while (Date.now() - t1 < 18000) { away ||= await banner(); await sleep(400); }
check(!away && (await p.getByText("Alpha", { exact: true }).first().isVisible()), "a slow list is not away either");
slowList = 0;

// Really gone: away, as before.
await srv.down();
await p.evaluate(() => { location.hash = "#/settings"; });
await sleep(300);
await p.evaluate(() => { location.hash = "#/library/all"; });
await p.getByText(/Can.t Reach the Server/).waitFor({ timeout: 20000 }).catch(() => {});
check(await banner(), "a server that is gone is away");
await browser.close();
site.close();
finish(srv.stop);
