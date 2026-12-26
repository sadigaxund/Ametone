// LIB-72: pinned groups come first in Browse, in the sidebar's order, in the row and the grid alike; pinning and unpinning
// glides every card from where it stood, and neither the row nor the page scrolls by itself.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/pinned-first-check.mjs   (a fresh `npm run build`)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("pinned-first");
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 2);
const NAMES = Array.from({ length: 16 }, (_, i) => `Artist ${String(i).padStart(2, "0")}`);
await Promise.all(NAMES.map((artist, i) => srv.upload({ id: `pf${i}`, title: `Song ${i}`, artist, audio: mp3 })));
await srv.api("PUT", "/pins", { items: [{ field: "artist", value: NAMES[9] }, { field: "artist", value: NAMES[3] }] });
const browser = await chromium.launch({ args: ["--mute-audio"] });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function run(phone) {
  const tag = phone ? "phone" : "computer";
  const ctx = await newContext(browser, phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" } : { viewport: { width: 1200, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("ametone.shared", "off"));
  const p = await ctx.newPage();
  await p.goto(`${srv.base}/#/library/browse/artist`);
  await p.locator("[data-flip]").first().waitFor();
  const cards = (n) => p.evaluate((n) => [...document.querySelectorAll("[data-flip]")].slice(0, n).map((e) => e.dataset.flip), n);
  const rest = NAMES.filter((_, i) => i !== 9 && i !== 3);
  check(same(await cards(16), [NAMES[9], NAMES[3], ...rest]), `${tag}: the grid has the pinned groups first, in the sidebar's order`);
  await p.getByRole("button", { name: "Show as a row" }).click();
  await sleep(500);
  check(same(await cards(12), [NAMES[9], NAMES[3], ...rest].slice(0, 12)), `${tag}: the row the same`);

  const scroller = () => p.evaluate(() => { let e = document.querySelector("[data-flip]").parentElement; while (e && e.scrollWidth <= e.clientWidth + 1) e = e.parentElement; return e?.scrollLeft ?? 0; });
  /** Where the cards stand just before and just after the press, and how far the glides start from there. */
  const press = (value) => p.evaluate(async (value) => {
    const all = () => [...document.querySelectorAll("[data-flip]")], was = new Map(all().map((e) => [e.dataset.flip, e.getBoundingClientRect().x + e.getBoundingClientRect().y * 1e4]));
    const order = all().map((e) => e.dataset.flip).join();
    document.querySelector(`[data-flip="${value}"] button[aria-pressed]`).click();
    for (let i = 0; i < 60 && all().map((e) => e.dataset.flip).join() === order; i++) await new Promise((r) => requestAnimationFrame(r));
    let moved = 0, off = 0;
    for (const e of all()) {
      const a = e.getAnimations().find((x) => x.effect.getKeyframes().some((k) => k.transform && k.transform !== "none"));
      if (!a || !was.has(e.dataset.flip)) continue;
      a.pause(); a.currentTime = 0; moved++;
      const r = e.getBoundingClientRect();
      if (Math.abs(r.x + r.y * 1e4 - was.get(e.dataset.flip)) > 1e4) off++;
      a.play();
    }
    return { moved, off };
  }, value);
  await p.evaluate(() => document.querySelectorAll("[data-flip]")[6].scrollIntoView({ inline: "start", block: "nearest" }));
  await sleep(500);
  const x = await scroller(), target = rest[5];
  let g = await press(target);
  await sleep(600);
  check(g.moved >= 5 && g.off === 0, `${tag}: pinning glides the cards from where they stood (${g.moved}, ${g.off} off)`);
  check(same((await cards(3)), [NAMES[9], NAMES[3], target]), `${tag}: the new pin stands after the others`);
  check(Math.abs((await scroller()) - x) < 2, `${tag}: the row keeps its place (${x} → ${await scroller()})`);
  g = await press(target);
  await sleep(600);
  check(g.moved >= 5 && g.off === 0 && same(await cards(12), [NAMES[9], NAMES[3], ...rest].slice(0, 12)), `${tag}: unpinning glides it back to its sorted place`);
  await ctx.close();
}
try { for (const phone of [false, true]) await run(phone); } catch (e) { check(false, String(e).slice(0, 300)); }
finish(async () => { await browser.close(); await srv.stop(); });
