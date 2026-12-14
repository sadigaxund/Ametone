// PLY-44, PLY-45: the player while the server is away and after it restarted, with two devices on one real server.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/player-away-check.mjs   (BROWSER=firefox; RELAY=1: the second
// device is a desktop app on that server)
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const pw = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("player-away");
const wav = path.join(srv.dir, "a.mp3");
tone(wav, 240, 220);
for (const [i, t] of ["Charlie", "Bravo", "Alpha"].entries()) {
  await srv.upload({ id: `away${i}`, title: t, audio: wav });
  await sleep(1100); // the newest is first in the list: Alpha, Bravo, Charlie
}
const U = new URL(srv.base);

// The second device reaches the server through this: `mute` lets nothing more through either way, like a dead line.
let mute = false, refuse = false;
const proxy = http.createServer((q, r) => {
  if (refuse && !/\/audio/.test(q.url)) return void r.writeHead(503).end();
  if (mute) return;
  const u = http.request({ host: U.hostname, port: U.port, path: q.url, method: q.method, headers: q.headers }, (a) => {
    r.writeHead(a.statusCode, a.headers);
    a.on("data", (d) => { if (!mute) r.write(d); });
    a.on("end", () => { if (!mute) r.end(); });
    a.on("error", () => { if (!mute) r.destroy(); });
  });
  u.on("error", () => { if (!mute) r.writeHead(503).end(); });
  q.pipe(u);
  r.on("close", () => u.destroy());
});
await new Promise((d) => proxy.listen(0, "127.0.0.1", d));
const FAR = `http://127.0.0.1:${proxy.address().port}`;
const relay = process.env.RELAY ? await startBackend("player-relay", { SAVE_DIRECTORY: undefined, REMOTE_URLS: FAR }) : null;
const VIA = relay?.base ?? FAR;
const back = (ms) => sleep(ms + (relay ? 14_000 : 0)); // the desktop app asks every 10 s whether its server is back

process.on("uncaughtException", async (e) => { console.error(e); await relay?.stop(); await srv.stop(); process.exit(1); });

const kind = process.env.BROWSER === "firefox" ? "firefox" : "chromium";
const browser = await pw[kind].launch(kind === "chromium" ? { args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] }
  : { firefoxUserPrefs: { "media.volume_scale": "0", "media.autoplay.default": 0 } });
async function open(base) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  });
  await p.goto(`${base}/#/library/all`);
  await p.getByText("Alpha", { exact: true }).first().waitFor();
  await sleep(1200);
  return p;
}
const now = (p) => p.evaluate(() => {
  const e = window.__els.find((x) => !x.paused) ?? window.__els.find((x) => x.src);
  return { sound: window.__els.some((x) => !x.paused && x.currentTime > 0), at: e?.currentTime ?? 0, src: e?.src ?? "" };
});
const panel = (p) => p.locator("[data-np-panel]");
const tap = (p, t) => p.getByText(t, { exact: true }).first().click();
const press = (p, name) => panel(p).getByRole("button", { name, exact: true }).click();
const shown = (p) => panel(p).innerText().then((t) => t.replace(/\s+/g, " "));
const seekOn = async (p) => { await panel(p).getByRole("slider", { name: "Seek" }).focus(); for (let i = 0; i < 4; i++) { await p.keyboard.press("PageUp"); await sleep(250); } };
const close = async (...ps) => { for (const p of ps) await p.context().close(); await fetch(`${srv.base}/playback/close`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"device":"check"}' }).catch(() => {}); await sleep(300); };

{
  const a = await open(srv.base), b = await open(VIA);
  await tap(a, "Alpha");
  await sleep(1500);
  await seekOn(a);
  await sleep(1500);
  check(/Alpha/.test(await shown(b)) && !(await now(b)).sound, "the second device shows the first one's track");
  await srv.down();
  await sleep(4500);
  check((await now(a)).sound, "the server stops: the device that plays goes on");
  check(await panel(b).getByRole("button", { name: "Play", exact: true }).count() === 1, "the other device's player stands still, paused");
  const at = Date.now();
  await press(a, "Pause");
  await sleep(600);
  check(!(await now(a)).sound, "Pause works while the server is away");
  await press(a, "Play");
  await sleep(600);
  check((await now(a)).sound && Date.now() - at < 4000, "and Play");
  await press(b, "Shuffle");
  await sleep(300);
  check(await panel(b).getByRole("button", { name: "Shuffle", exact: true }).getAttribute("aria-pressed") === "true", "Shuffle works on the other device");
  await press(a, "Pause");
  await sleep(600);
  // The server is back and knows of nobody: one press goes on from the position on screen.
  await srv.back();
  await sleep(7000);
  await close(a);
  await sleep(500);
  await close(b);
}
{
  const a = await open(srv.base), b = await open(VIA);
  await tap(a, "Alpha");
  await sleep(1500);
  await seekOn(a);
  await sleep(1500);
  await press(a, "Pause");
  await sleep(1000);
  await a.context().close();
  await srv.down();
  await sleep(1000);
  await srv.back();
  await back(7000);
  check(/Alpha/.test(await shown(b)), "after a restart the track of a device that is gone is still on screen");
  await press(b, "Play");
  await sleep(2500);
  const s = await now(b);
  check(s.sound && s.at > 110 && s.at < 135, `one press plays it from the position on screen (${s.at.toFixed(0)} s of 240)`);
  await close(b);
}
{
  // Restarted without the page noticing: its first press carries an old version.
  const a = await open(srv.base);
  await tap(a, "Alpha");
  await sleep(1500);
  await seekOn(a);
  await sleep(800);
  await press(a, "Pause");
  await sleep(800);
  await srv.down();
  await srv.back();
  await press(a, "Play");
  await sleep(2500);
  const s = await now(a);
  check(s.sound && s.at > 110 && s.at < 135, `one press right after a restart goes on (${s.at.toFixed(0)} s)`);
  await close(a);
}
{
  // Cut off while another device's track is on screen: Play goes on here, where it shows.
  const a = await open(srv.base), b = await open(VIA);
  await tap(a, "Alpha");
  await sleep(1500);
  await seekOn(a);
  await press(a, "Pause");
  await sleep(1000);
  refuse = true;
  proxy.closeAllConnections();
  await sleep(1500);
  await press(b, "Play");
  await sleep(relay ? 6000 : 2500);
  const s = await now(b);
  check(s.sound && s.at > 110 && s.at < 140, `cut off, Play goes on with the other device's track at its place (${s.at.toFixed(0)} s)`);
  await press(b, "Next");
  await sleep(1500);
  check((await now(b)).sound && /Bravo|Charlie/.test(await shown(b)), "and Next works");
  refuse = false;
  await back(6000);
  await close(a, b);
}
{
  // Apart: both play, and the last press goes on.
  for (const last of ["a", "b"]) {
    const a = await open(srv.base), b = await open(VIA);
    await tap(a, "Alpha");
    await sleep(1500);
    refuse = true;
    proxy.closeAllConnections();
    await sleep(1500);
    await tap(b, "Bravo");
    await sleep(1500);
    if (last === "a") { await press(a, "Next"); await sleep(1200); }
    const [x, y] = [await now(a), await now(b)];
    if (last === "a") check(x.sound, "apart, the first device plays on");
    else check(x.sound, "apart, both may play");
    check(y.sound, "apart, the cut off device plays what was pressed", y);
    refuse = false;
    await back(8000);
    const [x2, y2] = [await now(a), await now(b)];
    check(last === "a" ? x2.sound && !y2.sound : y2.sound && !x2.sound, `back together: the one pressed last (${last}) goes on, the other stops ${JSON.stringify([x2.sound, y2.sound])}`);
    await close(a, b);
  }
}
{
  // A line that died without a word: noticed after 40 s of silence, or by the first press.
  const a = await open(srv.base), b = await open(VIA);
  await tap(a, "Alpha");
  await sleep(1500);
  await press(a, "Pause");
  await sleep(1000);
  mute = true;
  await sleep(500);
  await press(b, "Shuffle");
  await sleep(6000);
  check(await panel(b).getByRole("button", { name: "Shuffle", exact: true }).getAttribute("aria-pressed") === "true", "a dead line: a press works here after 5 s without an answer");
  mute = false;
  proxy.closeAllConnections();
  await back(7000);
  await tap(a, "Charlie");
  await sleep(2500);
  check(/Charlie/.test(await shown(b)), "and the connection is there again by itself");
  mute = true;
  await sleep(50_000);
  mute = false;
  await sleep(20_000);
  await tap(a, "Bravo");
  await sleep(2500);
  check(/Bravo/.test(await shown(b)), "a silent connection is opened again");
  await close(a, b);
}
await browser.close();
finish(async () => { proxy.closeAllConnections(); proxy.close(); await relay?.stop(); await srv.stop(); });
