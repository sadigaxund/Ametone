// PLY-59: a phone controls a Standalone device: connecting, every control, the ways it ends, restarts, tracks only here.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/remote-control-check.mjs [folder for screenshots]
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("control");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 240, 220);
for (const [i, t] of ["Only Here", "Echo", "Delta", "Charlie", "Bravo", "Alpha"].entries()) {
  await srv.upload({ id: `ctl${i}`, title: t, audio: mp3 });
  await sleep(1100); // the newest is first in the list: Alpha to Echo
}

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
let tvId = "";
async function open(width, alone) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block", hasTouch: width < 600, isMobile: width < 600 });
  const p = await ctx.newPage();
  if (alone) p.on("request", (r) => { tvId = new URL(r.url()).searchParams.get("device") ?? tvId; });
  p.on("pageerror", (e) => check(false, `page error: ${e.message}`));
  await p.addInitScript((alone) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    if (alone) localStorage.setItem("ametone.separate", "1");
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  }, alone);
  // One track as if it were only on this phone (a negative id, as the app gives its own).
  if (!alone) await p.route(/\/library(\?.*)?$/, async (r) => {
    const a = await r.fetch(), j = await a.json();
    for (const t of j.items ?? []) if (t.title === "Only Here") Object.assign(t, { id: -Math.abs(t.id), track_id: "ph1", youtube_id: "ph1" });
    await r.fulfill({ json: j });
  });
  await p.goto(`${srv.base}/#/library/all`);
  await p.getByText("Alpha", { exact: true }).first().waitFor();
  await sleep(1000);
  return p;
}
const sounds = (p) => p.evaluate(() => window.__els.some((x) => !x.paused && x.currentTime > 0));
const place = (p) => p.evaluate(() => (window.__els.find((x) => !x.paused) ?? window.__els.find((x) => x.currentTime))?.currentTime ?? 0);
const bar = (p) => p.locator("[data-player-island-bar], [data-np-panel] [data-pane=player], [data-pane=dock]").first();
const shows = async (p, t) => (await bar(p).innerText().catch(() => "")).includes(t);
const tap = (p, t) => p.locator("[data-row-main]").filter({ hasText: t }).first().click();
/** Wait until it is so, at most `ms`. */
async function until(fn, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await fn()) return true;
  return false;
}
const full = async (p) => { await p.getByRole("button", { name: "Open player" }).first().click(); await sleep(700); };
const small = async (p) => { await p.keyboard.press("Escape"); await sleep(700); };
const sheet = (p) => p.locator("[data-player][role=dialog]");
async function pick(p, name) {
  await sheet(p).getByRole("button", { name: /^(Play on another device|Playing on )/ }).click();
  await p.getByRole("menuitem").filter({ hasText: name }).click();
}
const on = (p) => p.getByRole("button", { name: /^Disconnect/ }).first().isVisible();
const shot = async (p, n) => { if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], `${n}.png`) }); };

const tv = await open(1280, true), ph = await open(390, false);
// Playing on the phone: it moves there.
await tap(ph, "Bravo");
await until(() => sounds(ph));
await ph.evaluate(() => { window.__els.find((x) => !x.paused).currentTime = 100; });
await sleep(500);
await full(ph);
await shot(ph, "phone-play-on");
await pick(ph, "Standalone");
check(await until(async () => (await sounds(tv)) && (await shows(tv, "Bravo")) && (await place(tv)) > 99), "playing here: the song goes on there, from the same place");
check(await until(async () => !(await sounds(ph)) && (await on(ph))), "silent here, and Disconnect is shown");
await shot(ph, "phone-full");
const btn = (n) => sheet(ph).getByRole("button", { name: n, exact: true });
await btn("Pause").click();
check(await until(async () => !(await sounds(tv))), "Pause here pauses there");
check(await until(() => btn("Play").isVisible()), "and shows as paused here");
await btn("Play").click();
check(await until(() => sounds(tv)), "Play here plays there");
await btn("Next").click();
check(await until(() => shows(tv, "Charlie")), "Next");
check(await until(async () => (await sheet(ph).innerText()).includes("Charlie")), "and this player shows the new track");
await btn("Previous").click();
check(await until(() => shows(tv, "Bravo")), "Previous");
await sheet(ph).getByRole("slider", { name: "Seek" }).focus();
for (let i = 0; i < 4; i++) await ph.keyboard.press("PageUp");
check(await until(async () => Math.abs((await place(tv)) - 120) < 12), `the seek bar moves it there (${(await place(tv)).toFixed(0)} s)`);
await sheet(ph).getByRole("button", { name: /^Repeat/ }).click();
check(await until(() => tv.getByRole("button", { name: /^Repeat: Repeat the list/ }).first().isVisible()), "Repeat");
await sheet(ph).getByRole("button", { name: /^Shuffle/ }).click();
check(await until(async () => (await tv.getByRole("button", { name: /^Shuffle/ }).first().getAttribute("aria-pressed")) === "true"), "Shuffle");
await sheet(ph).getByRole("button", { name: /^Shuffle/ }).click();
await small(ph);
await shot(ph, "phone-small");
const mine = ph.locator("[data-row-main]").filter({ hasText: "Only Here" }).first();
check((await mine.getAttribute("aria-disabled")) === "true", "a track only on this phone is greyed");
await mine.click({ force: true });
await sleep(700);
check(!(await shows(tv, "Only Here")) && (await shows(ph, "Bravo")), "and a tap on it changes nothing");
await tap(ph, "Echo");
check(await until(async () => (await shows(tv, "Echo")) && (await sounds(tv)) && !(await sounds(ph))), "a track tapped here plays there, and never here");
await tap(tv, "Delta");
check(await until(() => shows(ph, "Delta")), "what is chosen on the device itself shows here");
// Up Next
await ph.getByRole("button", { name: /^More actions for Alpha/ }).first().click();
await ph.getByRole("button", { name: "Play Next" }).first().click();
await sleep(900);
await tv.getByRole("button", { name: "Next", exact: true }).first().click();
check(await until(() => shows(tv, "Alpha")), "Play Next here is Up Next there");
// A restart here
await ph.reload();
check(await until(async () => (await on(ph)) && (await shows(ph, "Alpha")), 12000), "after a restart here it is connected again");
check((await sounds(tv)) && !(await sounds(ph)), "and nothing changed there");
// Disconnect
await ph.getByRole("button", { name: /^Disconnect/ }).first().click();
check(await until(async () => (await shows(ph, "Bravo")) && !(await on(ph))), "Disconnect: its own song is back");
await sleep(700);
check((await sounds(tv)) && !(await sounds(ph)), "paused, and the device plays on");
// Paused here, playing there: it keeps its own.
await full(ph);
await pick(ph, "Standalone");
check(await until(async () => (await on(ph)) && (await sheet(ph).innerText()).includes("Alpha")), "paused here while it plays: it keeps its song, and is controlled");
check(await sounds(tv) && (await shows(tv, "Alpha")), "without a break");
await small(ph);
// Closed there
await tv.locator("[data-np-panel]").hover();
await tv.getByRole("button", { name: "Close Player" }).first().click();
check(await until(async () => !(await on(ph)) && (await shows(ph, "Bravo"))), "the player closed there: disconnected, its own song is back");
check(!(await sounds(ph)), "and silent");
// Both paused: this one's song goes there and plays; then closed here.
await full(ph);
await pick(ph, "Standalone");
check(await until(async () => (await sounds(tv)) && (await shows(tv, "Bravo"))), "nothing plays there: this song starts there");
await small(ph);
await ph.setViewportSize({ width: 1280, height: 800 });
await sleep(900);
await shot(ph, "computer-library");
await ph.evaluate(() => { location.hash = "#/stats"; });
await sleep(900);
await shot(ph, "computer-bar");
await ph.getByRole("button", { name: "Close Player" }).first().click();
check(await until(async () => !(await sounds(tv)) && (await tv.getByText("Pick a track to play.").isVisible())), "closed here: closed there too");
check(await until(async () => !(await on(ph)) && (await bar(ph).count()) === 0), "and here");
// An hour without music there (said by that device; the clock is not turned here)
await ph.evaluate(() => { location.hash = "#/library/all"; });
await sleep(500);
await tap(ph, "Delta");
await until(() => sounds(ph));
await full(ph);
await pick(ph, "Standalone");
await until(() => on(ph));
await sleep(600);
const said = { device: tvId, track_id: "x", position: 0, duration: 1, playing: false, loading: false, pos: 0, order: [], queue: [], shuffle: false, repeat: "off", label: "", sleep: "off", sleepLeft: 0, idle: 3_700_000, ack: {} };
await sleep(4200); // past the last press's answer
await fetch(`${srv.base}/playback/controlled`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(said) });
check(await until(async () => !(await on(ph)), 2000), "an hour without music there: disconnected");
await small(ph);
await tv.getByRole("button", { name: "Close Player" }).first().click({ force: true });
// The device goes away
await ph.evaluate(() => { location.hash = "#/library/all"; });
await sleep(500);
await tap(ph, "Charlie");
await until(() => sounds(ph));
await full(ph);
await pick(ph, "Standalone");
await until(() => on(ph));
await small(ph);
await tv.context().close();
check(await until(async () => !(await on(ph)) && (await shows(ph, "Charlie")), 14000), "its app closed: disconnected by itself");
check(!(await sounds(ph)), "and nothing starts here");
await browser.close();
finish(() => srv.stop());
