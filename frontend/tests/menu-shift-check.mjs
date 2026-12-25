// VIS-45: opening a menu or a dialog moves nothing on the page, and the page behind it does not scroll.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/menu-shift-check.mjs   (after npm run build; needs ffmpeg)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("menushift");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60, 220);
for (let i = 0; i < 16; i++) await srv.upload({ id: `ms${i}`, title: `Song ${i}`, artist: `Artist ${i}`, audio: mp3 });
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"], ignoreDefaultArgs: ["--hide-scrollbars"] });
const p = await (await newContext(browser, { viewport: { width: 1440, height: 700 }, serviceWorkers: "block" })).newPage();
p.setDefaultTimeout(8000);
await p.addInitScript(() => localStorage.setItem("ametone.shared", "off"));
await p.route("**/config", async (r) => {
  const j = await (await r.fetch()).json();
  await r.fulfill({ json: { ...j, auth: { ...j.auth, enabled: true, user: { id: "x", name: "Tester", role: "admin", admin: true } } } });
});
const places = () => p.evaluate(() => JSON.stringify(["header", "header a", "#app-main", "[data-np-panel]", ".island"].map((s) => {
  const r = document.querySelector(s)?.getBoundingClientRect();
  return r && [s, r.left, r.right, r.top].map((n) => (typeof n === "number" ? Math.round(n * 10) / 10 : n));
})));
async function opens(name, button, view) {
  await p.evaluate((v) => { location.hash = `#/${v}`; }, view);
  await sleep(900);
  const bar = await p.evaluate(() => innerWidth - document.documentElement.clientWidth), before = await places(), y = await p.evaluate(() => scrollY);
  await button.click();
  await p.locator("[role=menu], [role=dialog]").first().waitFor();
  await sleep(350);
  const after = await places();
  check(bar > 0 && after === before, `${name}: nothing moves${after === before ? "" : `\n    ${before}\n    ${after}`}${bar ? "" : " (no scrollbar to test with)"}`);
  await p.mouse.move(600, 650);
  await p.mouse.wheel(0, 300);
  await sleep(300);
  check(await p.evaluate(() => scrollY) === y, "  and the page behind stays where it is");
  await p.keyboard.press("Escape");
  await sleep(300);
}
await p.goto(`${srv.base}/#/library/all`);
await p.locator("[data-pick-index] [data-row-main]:visible").first().click();
const account = p.getByRole("button", { name: "Account: Tester" });
await opens("the account menu in the Library", account, "library/all");
await opens("the account menu in Settings", account, "settings");
await opens("a song's menu", p.locator("[data-pick-index] button[aria-haspopup=menu]:visible").first(), "library/all");
await opens("New Playlist", p.getByRole("button", { name: "New Playlist" }).first(), "library/all");
await browser.close();
finish(srv.stop);
