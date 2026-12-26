// STY-33 with two devices of one account: music moved or sent to the one with a session. Own backend, Chromium.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/study-devices-check.mjs
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("study-devices");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 120, 220);
await srv.upload({ id: "one", title: "Song One", audio: mp3 });
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
async function device(hash) {
  const p = await (await newContext(browser, { viewport: { width: 1280, height: 860 }, serviceWorkers: "block" })).newPage();
  p.setDefaultTimeout(9000);
  await p.addInitScript(() => { window.ALL = []; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!ALL.includes(this) && !(this.loop && this.src.startsWith("blob:"))) ALL.push(this); return play.call(this); }; });
  await p.goto(`${srv.base}/#/${hash}`);
  await sleep(1500);
  return p;
}
const sounds = (p, want) => p.waitForFunction((w) => ALL.some((a) => !a.paused && a.currentTime > 0) === w, want).then(() => true, () => false);
const study = await device("study"), other = await device("library/all");
await study.getByRole("radio", { name: "None" }).click();
await study.getByRole("button", { name: "Start Session" }).click();
await other.locator("[data-pick-index] [data-row-main]:visible").first().click();
check(await sounds(other, true) && await study.locator("[data-study-island]").count() === 1, "the other device plays, the session has its island");
const third = await device("stats");
check(await third.locator(".island").getByText("Song One").waitFor().then(() => true, () => false), "a device opened on Stats shows what plays");
await third.context().close();
const ask = study.getByText("End the session?");
await other.locator("[data-np-panel]").getByRole("button", { name: /Devices|Playing on|device/i }).first().click();
await sleep(500);
const row = other.getByRole("menuitem").or(other.getByRole("option")).or(other.getByRole("button")).filter({ hasNotText: /This device/i }).filter({ hasText: /Chrom|Linux|Browser/i }).first();
await row.click();
check(await ask.waitFor().then(() => true, () => false), "moved to the device with the session, that device asks");
await sleep(500);
check(await sounds(study, false), "nothing sounds there meanwhile");
await study.getByRole("button", { name: "End Session" }).click();
check(await sounds(study, true) && await sounds(other, false), "End Session: it plays there and stops here");
check(await study.locator("[data-study-island]").count() === 0, "and the session is over");
await browser.close();
finish(srv.stop);
