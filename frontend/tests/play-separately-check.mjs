// PLY-46: Play Separately on one of two devices of one account, switched on and off while music plays.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/play-separately-check.mjs [folder for screenshots]
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("separate");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 240, 220);
for (const [i, t] of ["Charlie", "Bravo", "Alpha"].entries()) {
  await srv.upload({ id: `sep${i}`, title: t, audio: mp3 });
  await sleep(1100); // the newest is first in the list: Alpha, Bravo, Charlie
}

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
async function open(width = 1400) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  });
  await p.goto(`${srv.base}/#/library/all`);
  await p.getByText("Alpha", { exact: true }).first().waitFor();
  await sleep(1200);
  return p;
}
const sounds = (p) => p.evaluate(() => window.__els.some((x) => !x.paused && x.currentTime > 0));
const panel = (p) => p.locator("[data-np-panel]");
const shown = (p) => panel(p).innerText();
const tap = (p, t) => p.getByText(t, { exact: true }).first().click();
const devicesButton = (p) => panel(p).getByRole("button", { name: /^(Play on another device|Playing on )/ }).count();
const go = (p, hash) => p.evaluate((h) => { location.hash = h; }, hash);
async function flip(p) {
  await go(p, "#/settings/playback");
  const s = p.getByRole("switch", { name: "Play Separately" });
  await s.waitFor();
  await s.click();
  await sleep(1500);
  const on = await s.isChecked();
  if (process.argv[2] && on) for (const [w, n] of [[1400, "computer"], [390, "phone"]]) {
    await p.setViewportSize({ width: w, height: 900 });
    await sleep(400);
    await s.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await sleep(300);
    await p.screenshot({ path: path.join(process.argv[2], `separate-${n}.png`), clip: { x: 0, y: 0, width: w, height: 900 } });
  }
  await p.setViewportSize({ width: 1400, height: 900 });
  await go(p, "#/library/all");
  await sleep(800);
  return on;
}

const a = await open(), b = await open();
await tap(a, "Alpha");
await sleep(1500);
check(/Alpha/.test(await shown(b)) && (await devicesButton(b)) === 1, "off: one player for both, with the device list");
check(await flip(a), "switched on while playing");
check(await sounds(a), "the music goes on");
check((await devicesButton(a)) === 0, "it has no list button");
check(!(await sounds(b)) && await panel(b).getByRole("button", { name: "Play", exact: true }).count() === 1, "the other device shows it paused, nothing plays there");
await tap(b, "Bravo");
await sleep(2000);
check(await sounds(a) && await sounds(b), "both play, each their own");
check(/Alpha/.test(await shown(a)) && /Bravo/.test(await shown(b)), "and show their own track");
await panel(a).getByRole("button", { name: "Next", exact: true }).click();
await sleep(1500);
check(await sounds(b) && /Bravo/.test(await shown(b)), "Next on one leaves the other alone");
await a.reload();
await sleep(2500);
check((await devicesButton(a)) === 0 && await sounds(b), "kept after a reload");
await tap(a, "Charlie");
await sleep(1500);
check(await sounds(a) && await sounds(b), "still each their own");
// Sent from the other device: it plays there by itself, and is paused here with its place kept.
const seek = (p, s) => p.evaluate((s) => { const e = window.__els.find((x) => !x.paused); if (e) e.currentTime = s; }, s);
const place = (p) => p.evaluate(() => window.__els.find((x) => !x.paused)?.currentTime ?? 0);
const send = async (p) => {
  await panel(p).getByRole("button", { name: /^(Play on another device|Playing on )/ }).click();
  await p.getByRole("menuitem").filter({ hasText: "Plays separately" }).click();
};
await seek(b, 100); await sleep(1200);
await panel(b).getByRole("button", { name: /^(Play on another device|Playing on )/ }).click();
check(await b.getByRole("menuitem").filter({ hasText: "Plays separately" }).count() === 1, "the other device's list names it");
await b.keyboard.press("Escape"); await sleep(300);
await send(b); await sleep(2500);
check(await sounds(a) && /Bravo/.test(await shown(a)) && await place(a) > 100, `sent: it plays there from the same place (${(await place(a)).toFixed(0)} s)`);
check(!(await sounds(b)) && /Bravo/.test(await shown(b)), "and is paused here, still on the track");
await panel(b).getByRole("button", { name: "Play", exact: true }).click(); await sleep(1500);
check(await sounds(a) && await sounds(b) && await place(b) > 100, "Play here goes on from the kept place, and the other plays on");
await a.context().setOffline(true); await a.evaluate(() => { window.__els.forEach((e) => e.pause()); });
await tap(b, "Alpha"); await sleep(1500); await send(b); await sleep(10500);
check(await sounds(b), "a device that does not start: the music stays here");
await a.context().setOffline(false); await a.reload(); await sleep(2500);
await tap(a, "Charlie"); await sleep(1500);
check(!(await flip(a)), "switched off while playing");
await sleep(1500);
check(await sounds(a) && !(await sounds(b)), "it takes the shared player over");
check(/Charlie/.test(await shown(b)) && (await devicesButton(a)) === 1, "and the other device shows it");
await browser.close();
finish(() => srv.stop());
