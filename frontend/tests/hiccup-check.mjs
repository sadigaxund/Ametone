// PHN-34, PLY-52, PLY-57, PLY-59, PLY-62: a cut or silent connection of 1 to 25 s while browsing, streaming, controlling and
// taking over, and how a device that is left shows on the others.
// Usage: VITE_CLIENT=1 npx vite build --outDir <dir> --emptyOutDir; AMETONE_PYTHON=<python> node frontend/tests/hiccup-check.mjs <dir> [stream|press|control|late|left]
import http from "node:http";
import path from "node:path";
import { faultyProxy, loadPlaywright, reporter, serveDir, sleep, startBackend, tone, until } from "./guard-lib.mjs";

const [dir, only] = process.argv.slice(2);
if (!dir) { console.error("usage: node hiccup-check.mjs <client build> [part]"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const SITE = await serveDir(dir);
const srv = await startBackend("hiccup");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 200, 220);
for (const [i, t] of ["Charlie", "Bravo", "Alpha"].entries()) await srv.upload({ id: `hic${i}`, title: t, audio: mp3 });
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

/** A device of its own, with its own way to the server. */
async function device({ alone = false, copies = false } = {}) {
  const net = await faultyProxy(srv.base), ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(({ base, alone, copies }) => {
    if (location.protocol === "about:") return;
    localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", mediaKey: "" }));
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    if (alone) localStorage.setItem("ametone.separate", "1");
    localStorage.setItem("ametone.offline.v1", JSON.stringify({ autoCopies: copies, autoCopiesChosen: true, downloadOn: "any" }));
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  }, { base: net.base, alone, copies });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => check(false, `page error: ${e.message}`));
  await p.goto(`${SITE}/#/library/all`);
  await p.locator("[data-row-main]").first().waitFor({ timeout: 15000 });
  await sleep(1500);
  p.net = net;
  p.fail = (how) => { net.fault = () => how; if (how === "cut") net.cut(); else net.mute = true; };
  p.heal = () => { if (net.mute) net.cut(); net.fault = () => 0; net.mute = false; };
  return p;
}
const sounds = (p) => p.evaluate(() => window.__els.some((x) => !x.paused && x.readyState >= 3 && x.currentTime > 0));
const press = (p, t) => p.locator("[data-row-main]").filter({ hasText: t }).first().click();
const text = (p) => p.evaluate(() => document.body.innerText);
const part = async (name, fn) => { if (!only || only === name) { console.log(`\n${name}`); await fn(); } };

const TIMES = [1, 2.5, 8, 15];
await part("stream", async () => {
  for (const how of ["cut", "silent"]) await Promise.all(TIMES.map(async (secs) => {
    const p = await device({ alone: true });
    await press(p, "Alpha");
    await until(() => sounds(p), 5000);
    p.fail(how);
    const broke = Date.now();
    await press(p, "Bravo");
    await p.evaluate(() => { location.hash = "#/library/playlists"; });
    let away = false, failed = false;
    for (; Date.now() - broke < secs * 1000; await sleep(100)) { const t = await text(p); away ||= /Library Away/.test(t); failed ||= /Could not play/.test(t); }
    p.heal();
    const t0 = Date.now(), ok = await until(async () => { failed ||= /Could not play/.test(await text(p)); return sounds(p); }, 25000);
    const took = ((Date.now() - t0) / 1000).toFixed(1);
    check(ok && !failed, `${how} ${secs} s: the streamed track pressed meanwhile plays by itself (${took} s after)`);
    if (secs < 3) check(!away, `${how} ${secs} s: nothing says the library is away`);
    if (how === "cut" && secs > 3) check(away, `${how} ${secs} s: the library shows as away meanwhile`);
    check(await until(async () => !/Library Away/.test(await text(p)), 12000), `${how} ${secs} s: and it is back by itself`);
    await p.context().close();
  }));
});

await part("press", async () => {
  const other = await device();
  for (const how of ["", "slow", "silent", "cut"]) for (const playing of [true, false]) {
    const p = await device({ copies: true });
    await until(() => p.evaluate(async () => {
      try {
        let n = 0;
        for await (const [k] of (await (await navigator.storage.getDirectory()).getDirectoryHandle("tracks")).entries()) if (k.endsWith(".ok")) n++;
        return n === 3;
      } catch { return false; }
    }), 40000);
    if (playing && !(await sounds(other))) { await press(other, "Alpha"); await until(() => sounds(other), 5000); }
    if (!playing) await other.evaluate(() => window.__els.forEach((x) => x.pause()));
    await sleep(700);
    if (how === "slow") p.net.fault = (u) => (u.pathname === "/playback/take" ? "late" : 0);
    else if (how) p.fail(how);
    const ms = await p.evaluate((t) => new Promise((done) => {
      const row = [...document.querySelectorAll("[data-row-main]")].find((r) => r.innerText.includes(t)), t0 = performance.now();
      row.click();
      const look = () => {
        if (window.__els.some((x) => !x.paused && x.readyState >= 3 && x.currentTime > 0)) done(Math.round(performance.now() - t0));
        else if (performance.now() - t0 > 9000) done(9999); else setTimeout(look, 10);
      };
      look();
    }), "Bravo");
    check(ms <= 500, `server ${how || "working"}, ${playing ? "another device playing" : "nothing playing"}: a stored track sounds after ${ms} ms`);
    p.heal();
    if (playing) check(await until(async () => !(await sounds(other)) && (await sounds(p)), 25000), "and the other device stops once the server answers");
    await p.context().close();
    await sleep(500);
  }
  await other.context().close();
});

await part("control", async () => {
  const tv = await device({ alone: true }), ph = await device();
  await press(ph, "Bravo");
  await until(() => sounds(ph), 5000);
  const name = /^Disconnect/, on = () => ph.getByRole("button", { name }).first().isVisible();
  const connect = async () => {
    await ph.getByRole("button", { name: /^(Play on another device|Playing on )/ }).first().click();
    await ph.getByRole("menuitem").filter({ hasText: "Standalone" }).first().click();
  };
  await connect();
  check(await until(async () => (await on()) && (await sounds(tv)), 8000), "controlling the device");
  for (const [how, secs] of [["cut", 1], ["cut", 8], ["cut", 15], ["silent", 3], ["silent", 15]]) {
    ph.fail(how);
    let off = false;
    for (const t0 = Date.now(); Date.now() - t0 < secs * 1000; await sleep(200)) off ||= !(await on());
    ph.heal();
    for (const t0 = Date.now(); Date.now() - t0 < 5000; await sleep(200)) off ||= !(await on());
    check(!off, `${how} ${secs} s: still controlled`);
    await sleep(3000);
  }
  ph.fail("cut");
  check(await until(async () => !(await on()), 30000), "no answer to 4 tries: control ends");
  ph.heal();
  check(await until(on, 15000), "and goes on by itself when the server answers");
  await tv.goto("about:blank");
  check(await until(async () => !(await on()), 30000), "the device is off: control ends");
  await tv.goto(`${SITE}/#/library/all`);
  await tv.locator("[data-row-main]").first().waitFor();
  await press(tv, "Alpha");
  check(await until(on, 12000), "it is back: controlled again by itself");
  await tv.goto("about:blank");
  await until(async () => !(await on()), 30000);
  await press(ph, "Charlie");
  await until(() => sounds(ph), 5000);
  await tv.goto(`${SITE}/#/library/all`);
  await tv.locator("[data-row-main]").first().waitFor();
  await press(tv, "Alpha");
  await sleep(6000);
  check(!(await on()) && (await sounds(ph)), "something was played here meanwhile: this device keeps its own");
  await ph.context().close();
  await tv.context().close();
});

await part("late", async () => {
  const track = (await srv.items())[0], key = track.track_id;
  const post = (path, body) => fetch(`${srv.base}/playback/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: "pc", ...body }) }).then((r) => r.json());
  for (const alone of [false, true]) {
    let id = "";
    const p = await device({ alone });
    p.on("request", (r) => { id = new URL(r.url()).searchParams.get("device") ?? id; });
    await p.reload();
    await until(() => id, 5000);
    await sleep(2000);
    const ask = async () => {
      if (alone) return void post("send", { target: id, track_id: key, position: 0, list: [key], order: [0], pos: 0, queue: [], shuffle: false, repeat: "off", label: "" });
      let s = await post("take", { version: (await post("close", {})).version });
      if (s.incoming) s = await post("started", {});
      s = await post("report", { track_id: key, list: [key], playing: true, position: 0 });
      await post("transfer", { target: id, version: s.version });
    };
    p.net.hold = true;
    await ask();
    await sleep(12000);
    p.net.hold = false;
    p.net.held.splice(0).forEach((pass) => pass());
    await sleep(3000);
    check(!(await sounds(p)), `${alone ? "music sent" : "Play On"}, heard 12 s late: it starts nothing`);
    await ask();
    check(await until(() => sounds(p), 8000), "  and in time it plays");
    await p.context().close();
  }
});

await part("left", async () => {
  let state = null;
  const watch = http.get(`${srv.base}/playback/events?device=watch&name=Watch&kind=browser`, (r) => {
    let buf = "";
    r.on("data", (d) => { buf += d; for (let i; (i = buf.indexOf("\n\n")) >= 0; buf = buf.slice(i + 2)) if (buf.startsWith("event: state")) state = JSON.parse(buf.slice(buf.indexOf("data: ") + 6, i)); });
  });
  const online = () => state?.devices.find((d) => d.id === state.active)?.online;
  const start = async () => {
    const p = await device();
    await press(p, "Alpha");
    await until(() => sounds(p), 6000);
    check(await until(() => state?.playing && online(), 5000), "a device plays");
    return p;
  };
  for (const [what, leave] of [["the tab closes", (p) => p.close()], ["the page is left", (p) => p.goto("about:blank")]]) {
    const p = await start(), t0 = Date.now();
    await leave(p);
    const ok = await until(() => state && !state.playing, 5000, 20);
    check(ok && Date.now() - t0 < 1500, `${what}: the others see it stopped (${Date.now() - t0} ms)`);
    await p.context().close();
  }
  for (const [how, secs] of [["cut", 3], ["cut", 15], ["silent", 15]]) {
    const p = await start();
    p.fail(how);
    let off = false;
    for (const t0 = Date.now(); Date.now() - t0 < secs * 1000 + 6000; await sleep(100)) { if (Date.now() - t0 > secs * 1000) p.heal(); off ||= !online(); }
    check(!off, `${how} ${secs} s while it plays: never Not Answering`);
    if (how === "silent") { await p.context().close(); continue; }
    if (secs === 15) {
      p.fail("cut");
      const t0 = Date.now(), gone = await until(() => state && !online(), 60000);
      check(gone && Date.now() - t0 < 32000, `gone without a word: Not Answering after ${Math.round((Date.now() - t0) / 1000)} s`);
    }
    await p.context().close();
  }
  watch.destroy();
});

await browser.close();
finish(srv.stop);
