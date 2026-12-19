// PLY-54, PLY-55, NAV-7: a tap on the loaded track starts it over, Shuffle and Repeat go off when the player is done,
// and the open page's tab goes to its top.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/tap-and-modes-check.mjs
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("tap-modes");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60, 220);
await Promise.all(Array.from({ length: 30 }, (_, i) => srv.upload({ id: `tm${i}`, title: `Song ${String(i).padStart(2, "0")}`, audio: mp3 })));
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

async function open(ctx) {
  const p = await ctx.newPage();
  await p.goto(`${srv.base}/#/library`);
  await p.getByText("Song 05", { exact: true }).first().waitFor();
  await sleep(1200);
  return p;
}
async function context(viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, serviceWorkers: "block", ...extra });
  await ctx.addInitScript(() => {
    sessionStorage.setItem("ametone.device.tab", "guard-device");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  });
  return ctx;
}
const sound = (p) => p.evaluate(() => { const e = window.__els.find((x) => x.src); return e ? { at: e.currentTime, on: !e.paused } : null; });
const SCROLLER = `(getComputedStyle(document.getElementById("app-main")).overflowY === "auto" ? document.getElementById("app-main") : document.documentElement)`;
const top = (p) => p.evaluate(`${SCROLLER}.scrollTop`);
const modes = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("ametone.player.modes") ?? "{}"));
const tab = (p, n) => p.getByRole("navigation", { name: "Main" }).getByRole("link", { name: n, exact: true });

const ctx = await context({ width: 1400, height: 900 });
let p = await open(ctx);
const row = (n) => p.locator("main").getByText(n, { exact: true }).first();
const panel = () => p.locator("[data-np-panel]");
const press = async (n) => { await panel().getByRole("button", { name: n, exact: n !== "Repeat" }).first().click(); await sleep(500); };

await row("Song 05").click();
await sleep(3500);
check((await sound(p)).at > 2, "a track plays");
await row("Song 05").click();
await sleep(900);
let s = await sound(p);
check(s.on && s.at < 2, `a tap on the playing track starts it over (${s.at.toFixed(1)} s)`);
await sleep(2500);
await press("Pause");
await sleep(600);
await row("Song 05").click();
await sleep(900);
s = await sound(p);
check(s.on && s.at < 2, `a tap on the paused track plays it from the start (${s.at.toFixed(1)} s)`);

await press("Shuffle");
await press("Repeat");
check((await modes(p)).shuffle && (await modes(p)).repeat !== "off", "Shuffle and Repeat are on");
await sleep(1200);
await press("Pause");
await sleep(800);
const again = async (ms) => {
  await sleep(1000);
  await p.evaluate((t) => localStorage.setItem("ametone.player.played", String(Date.now() - t)), ms);
  await p.close();
  p = await open(ctx);
};
await again(50 * 60_000);
check((await modes(p)).shuffle && (await modes(p)).repeat !== "off", "opened again within the hour: both stay on");
await again(61 * 60_000);
const kept = await p.evaluate(() => JSON.parse(localStorage.getItem("ametone_resume.list")));
check(!(await modes(p)).shuffle && (await modes(p)).repeat === "off", "after an hour: both are off");
check(!kept.shuffle && kept.repeat === "off" && kept.order === null && kept.list.length === 30, "the list stays, in its own order");
check((await panel().innerText()).includes("Song 05"), "the track stays");
await press("Shuffle");
await p.evaluate(() => localStorage.setItem("ametone.player.played", String(Date.now() - 1000)));
check((await modes(p)).shuffle, "Shuffle can be chosen again while paused");
await panel().getByRole("button", { name: "Close Player" }).click({ force: true });
await sleep(600);
check(!(await modes(p)).shuffle, "closing the player puts Shuffle off");

for (const [label, vp, extra] of [["computer", { width: 1100, height: 500 }], ["phone", { width: 390, height: 700 }], ["reduced motion", { width: 390, height: 700 }, { reducedMotion: "reduce" }]]) {
  const c = await context(vp, extra);
  const q = await open(c);
  await q.evaluate(`${SCROLLER}.scrollTo({ top: 600, behavior: "instant" })`);
  await sleep(200);
  const from = await top(q);
  await tab(q, "Settings").click();
  await sleep(500);
  check((await top(q)) === 0, `${label}: another tab starts at its own top (${await top(q)})`);
  await tab(q, "Library").click();
  await sleep(500);
  check(from > 0 && (await top(q)) === from, `${label}: coming back keeps the scroll (${from})`);
  await tab(q, "Library").click();
  if (extra) { await sleep(60); check((await top(q)) === 0, `${label}: at the top at once`); }
  else { await sleep(1500); check((await top(q)) === 0, `${label}: a press on the open tab goes to the top`); }
  await c.close();
}
await browser.close();
finish(srv.stop);
