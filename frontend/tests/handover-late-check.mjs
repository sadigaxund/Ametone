// Two devices, and messages that come late (PLY-45; the owner's phone, 2026-12-12: sound without a player on screen).
// A proxy between the "phone" and the server holds the event stream back, slows the tracks down, or cuts the stream.
// Whatever the order, one tap gives sound AND the player, the other device stays silent, and a real takeover or a
// close on the other device still works.
//
//   python3 backend/main.py --demo --host 127.0.0.1 --port 8743
//   node frontend/tests/handover-late-check.mjs [baseUrl]            (default http://127.0.0.1:8743)
// Playwright as in preview-click-probe.mjs (PLAYWRIGHT=/abs/path/index.mjs). Muted. Exit code 1 when a check fails.
import http from "node:http";
const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { chromium } = await import(PW);
const BASE = new URL(process.argv[2] ?? "http://127.0.0.1:8743");
let failed = 0;
const check = (ok, what, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `  (${JSON.stringify(detail)})`}`); if (!ok) failed++; };

let behind = 0, load = 0, cut = false;
const streams = new Set();
const proxy = http.createServer((q, r) => {
  const ev = q.url.startsWith("/playback/events");
  if (ev && cut) return q.socket.destroy();
  const go = () => {
    const u = http.request({ host: BASE.hostname, port: BASE.port, path: q.url, method: q.method, headers: q.headers }, (a) => {
      r.writeHead(a.statusCode, a.headers);
      if (ev) a.on("data", (d) => setTimeout(() => r.write(d), behind));
      else a.pipe(r);
    });
    u.on("error", () => r.destroy());
    q.pipe(u);
    if (ev) { streams.add(q.socket); q.socket.on("close", () => { streams.delete(q.socket); u.destroy(); }); }
  };
  if (/\/audio\?/.test(q.url)) setTimeout(go, load); else go();
});
await new Promise((done) => proxy.listen(0, "127.0.0.1", done));
const VIA = `http://127.0.0.1:${proxy.address().port}`;

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
async function open(base) {
  const ctx = await browser.newContext({ viewport: { width: 384, height: 832 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  });
  await p.goto(`${base}/#/library/all`);
  await p.waitForTimeout(2500);
  return p;
}
const state = (p) => p.evaluate(() => ({ sound: window.__els.some((e) => !e.paused && e.currentTime > 0.3), island: document.documentElement.hasAttribute("data-player-island") }));
const good = (s) => s.sound && s.island;
const gone = (s) => !s.sound && !s.island;
const titles = (await (await fetch(new URL("/library", BASE))).json()).items.filter((t) => !t.unresolved && t.duration > 60).map((t) => t.title);
const only = titles.filter((t, i) => t && titles.indexOf(t) === i && titles.lastIndexOf(t) === i);
const tap = async (p, name) => { const row = p.getByText(name, { exact: true }).first(); await row.scrollIntoViewIfNeeded(); await row.click(); };
const closeAll = (p) => p.evaluate(() => fetch("/playback/close", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: sessionStorage.getItem("ametone.device.tab") }) }));
/** Two fresh devices; the other one played last and its player was closed. */
async function scene() {
  behind = 0; load = 0; cut = false;
  const desk = await open(BASE.origin), phone = await open(VIA);
  await tap(desk, only[0]);
  await desk.waitForTimeout(2000);
  await closeAll(desk);
  await phone.waitForTimeout(1000);
  return { desk, phone, done: () => Promise.all([desk.context().close(), phone.context().close()]) };
}

for (const [b, l] of [[0, 0], [60, 0], [250, 0], [60, 400], [250, 400], [700, 400]]) {
  const s = await scene();
  behind = b; load = l;
  await s.phone.waitForTimeout(b);
  await tap(s.phone, only[1]);
  await s.phone.waitForTimeout(3500);
  const ph = await state(s.phone), de = await state(s.desk);
  check(good(ph) && !de.sound, `stream ${b} ms behind, track after ${l} ms: a tap plays and shows the player`, { ph, de });
  if (b === 250 && l === 400) {
    await tap(s.desk, only[2]);
    await s.desk.waitForTimeout(3000);
    const p2 = await state(s.phone), d2 = await state(s.desk);
    check(good(d2) && !p2.sound && p2.island, "the other device then takes over: it plays, this one shows it", { p2, d2 });
    await tap(s.phone, only[1]);
    await s.phone.waitForTimeout(3000);
    check(good(await state(s.phone)) && !(await state(s.desk)).sound, "and back again");
    await closeAll(s.desk);
    await s.phone.waitForTimeout(1500);
    check(gone(await state(s.phone)) && gone(await state(s.desk)), "closed on the other device: closed here too", await state(s.phone));
  }
  await s.done();
}
{
  const s = await scene();
  cut = true;
  for (const x of streams) x.destroy();
  await s.phone.waitForTimeout(1000);
  await tap(s.phone, only[1]);
  await s.phone.waitForTimeout(2500);
  check(good(await state(s.phone)), "the stream away: a tap plays");
  cut = false;
  await s.phone.waitForTimeout(6000);
  const ph = await state(s.phone), de = await state(s.desk);
  check(good(ph) && de.island && !de.sound, "the stream back: still playing with its player, and the other device shows it", { ph, de });
  await s.done();
}
{
  // The other device plays on while this one, cut off, starts a track: the newest press wins when it is back.
  const s = await scene();
  await tap(s.desk, only[0]);
  await s.desk.waitForTimeout(2000);
  cut = true;
  for (const x of streams) x.destroy();
  await s.phone.waitForTimeout(1000);
  await tap(s.phone, only[1]);
  await s.phone.waitForTimeout(2500);
  cut = false;
  await s.phone.waitForTimeout(6000);
  const ph = await state(s.phone), de = await state(s.desk);
  check(good(ph) && !de.sound, "both played while apart: only the one pressed last goes on", { ph, de });
  await s.done();
}
await browser.close();
proxy.close();
console.log(failed ? `${failed} failed` : "all checks passed");
process.exit(failed ? 1 : 0);
