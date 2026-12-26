// PLY-67: what the system pauses (a call, another music app) stays silent until it gives the sound back, in the app build
// with Background Sound and Study's Ambience, in the web page with a song. The system is played by the plain pause / play.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; AMETONE_PYTHON=<python> node frontend/tests/sounds-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node sounds-check.mjs <app build>"); process.exit(2); }
const { chromium, devices } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".ogg": "audio/ogg" };
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : decodeURIComponent(p));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const srv = await startBackend("sounds");
const stop = async () => { await browser.close(); site.close(); await srv.stop(); };
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

/** Loops counts Background Sound's and Ambience's sounding loops; HOLD is the silent element. */
const spy = (ls) => {
  localStorage.setItem("ametone.shared", "off");
  localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
  for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, JSON.stringify(v));
  window.LOOPS = new Set(); window.ELS = [];
  const { start, stop } = AudioBufferSourceNode.prototype, { play, pause } = HTMLMediaElement.prototype;
  AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) LOOPS.add(this); return start.apply(this, a); };
  AudioBufferSourceNode.prototype.stop = function (...a) { LOOPS.delete(this); return stop.apply(this, a); };
  HTMLMediaElement.prototype.play = function () { if (!ELS.includes(this)) ELS.push(this); return play.call(this); };
  window.system = (on, el) => (on ? play : pause).call(el);
  window.hold = () => ELS.find((e) => e.loop);
};
const open = async (base, ls) => {
  const ctx = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "block" });
  await ctx.addInitScript(spy, ls);
  const p = await ctx.newPage();
  await p.goto(base);
  return { ctx, p, loops: () => p.evaluate(() => LOOPS.size), holds: () => p.evaluate(() => !!hold() && !hold().paused) };
};
const until = async (fn, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await fn()) return true; return false; };

try {
  const ls = { "ametone.ambient": { on: true, volume: 0.8, mix: "night" }, "ametone.study": { sound: "ambience", mix: "night", bell: false } };
  const { ctx, p, loops, holds } = await open(`http://127.0.0.1:${site.address().port}/#/study`, ls);
  await p.mouse.click(200, 5);
  check(await until(async () => (await loops()) > 0 && (await holds())), "Background Sound plays and has the system's sound");
  await p.evaluate(() => system(false, hold()));
  check(await until(async () => (await loops()) === 0, 2000), "a call silences it");
  await sleep(2500);
  check((await loops()) === 0 && !(await holds()), "and it stays silent during the call");
  await p.evaluate(() => system(true, hold()));
  check(await until(async () => (await loops()) > 0), "after the call it goes on");
  await p.getByRole("button", { name: /Start Session/ }).first().click();
  await sleep(3000);
  check((await loops()) > 0 && (await holds()), "a session's Ambience plays with the system's sound");
  const before = await p.evaluate(() => { window.OLD = new Set(LOOPS); return LOOPS.size; });
  await p.evaluate(() => system(false, hold()));
  check(before > 0 && await until(async () => (await loops()) === 0, 2500), "a call silences Ambience too, and Background Sound does not come in its place");
  await p.evaluate(() => system(true, hold()));
  check(await until(async () => (await loops()) > 0), "after the call Ambience goes on");
  await p.evaluate(() => system(false, hold()));
  await sleep(1200);
  await p.getByRole("button", { name: /^Stop/ }).first().click();
  await p.evaluate(() => system(true, hold()));
  check(await until(async () => !(await holds()) || (await loops()) > 0, 7000), "a session ended during the call leaves no silent sound behind");
  await ctx.close();

  const mp3 = path.join(srv.dir, "a.mp3");
  tone(mp3, 60);
  await srv.upload({ id: "id1", title: "Song 1", audio: mp3 });
  const w = await open(`${srv.base}/#/library/all`, { "ametone.ambient": ls["ametone.ambient"] });
  await w.p.mouse.click(200, 5);
  check(await until(async () => (await w.loops()) > 0), "web page: Background Sound plays");
  await w.p.getByText("Song 1").first().click();
  const song = () => w.p.evaluate(() => { const e = ELS.find((x) => !x.loop && x.src); return !!e && !e.paused && e.currentTime > 0.5; });
  check(await until(song) && await until(async () => (await w.loops()) === 0, 4000), "web page: a song plays, Background Sound waits");
  await w.p.evaluate(() => system(false, ELS.find((x) => !x.loop && x.src)));
  await sleep(3500);
  check((await w.loops()) === 0 && !(await song()), "web page: the song paused by a call brings no Background Sound");
  await w.p.evaluate(() => system(true, ELS.find((x) => !x.loop && x.src)));
  await sleep(500);
  await w.p.evaluate(() => ELS.find((x) => !x.loop && x.src).pause());
  check(await until(async () => (await w.loops()) > 0), "web page: paused by hand after it, Background Sound comes back");
} catch (e) { check(false, String(e).slice(0, 300)); }
finish(stop);
