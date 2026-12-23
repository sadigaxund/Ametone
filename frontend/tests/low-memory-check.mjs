// VIS-42: a device with little memory starts without effects, for every account, and once after a start that was cut off.
//   node frontend/tests/low-memory-check.mjs <url of a running --demo server>
import { loadPlaywright, newContext, reporter, sleep } from "./guard-lib.mjs";
const base = process.argv[2];
const { check, finish } = reporter();
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chromium" });
async function page(low, seed) {
  const ctx = await newContext(browser, { serviceWorkers: "block", viewport: { width: 960, height: 540 } });
  await ctx.addInitScript((low) => { if (low) window.ametoneLowMemory = true; }, low);
  const p = await ctx.newPage();
  await p.route("**/seed", (r) => r.fulfill({ contentType: "text/html", body: "<p>" }));
  await p.goto(`${base}/seed`);
  await p.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
  const start = async () => { await p.goto(`${base}/#/library`); await p.reload(); await sleep(1200); return p.evaluate(() => document.querySelectorAll(".backdrop canvas").length); };
  return { p, start };
}
const fog = JSON.stringify({ look: "fog" });
{ const { start } = await page(false, {}); check((await start()) > 0, "an ordinary device starts with effects"); }
{ const { start } = await page(true, {}); check((await start()) === 0, "little memory: a new account starts without"); }
{
  const { p, start } = await page(true, { "ametone.backdrop": fog, "ametone.rain": "steady", "ametone.account.b.ametone.backdrop": fog, "ametone.account.b.ametone.rain": "steady" });
  check((await start()) === 0, "effects saved before go off once");
  const other = await p.evaluate(() => [JSON.parse(localStorage["ametone.account.b.ametone.backdrop"]).look, localStorage["ametone.account.b.ametone.rain"]]);
  check(other[0] === "none" && other[1] === undefined, "for the other accounts on the device too");
  await p.evaluate((f) => { localStorage["ametone.backdrop"] = f; }, fog);
  check((await start()) > 0, "a look chosen after that stays");
  await p.goto(`${base}/seed`);
  await p.evaluate(() => { localStorage["ametone.starting"] = "1"; });
  await p.goto(`${base}/#/library`); await sleep(1200);
  check((await p.evaluate(() => document.querySelectorAll(".backdrop canvas").length)) === 0, "after a start that was cut off: without effects");
  check((await p.evaluate(() => JSON.parse(localStorage["ametone.backdrop"]).look)) === "fog", "the chosen look stays saved");
  check((await start()) > 0, "and only once");
}
{
  const { p } = await page(true, {});
  await p.goto(`${base}/#/library`); await p.waitForSelector("[data-pick-index]"); await sleep(600);
  await p.locator("[data-pick-index] [data-row-main]").first().click(); await sleep(1500);
  const moved = await p.evaluate(async () => {
    const shape = () => [...document.querySelectorAll("header svg rect")].map((r) => r.getAttribute("height")).join();
    const seen = new Set();
    for (let i = 0; i < 10; i++) { seen.add(shape()); await new Promise((r) => setTimeout(r, 80)); }
    return { shapes: seen.size, bars: [...document.getAnimations()].filter((a) => a.animationName === "eq-bar").map((a) => a.playState) };
  });
  check(moved.shapes === 1, "the logo's bars stand still while a track plays");
  check(moved.bars.length === 3 && moved.bars.every((s) => s === "paused"), "so do the ones on its cover, and they stay visible");
}
finish(() => browser.close());
