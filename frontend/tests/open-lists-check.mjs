// VIS-40: a picker opens downward into the room below its button, an open list closes when the page scrolls, a held
// button keeps its open list still, and the Filter panel scrolls with the page and closes on Esc or a tap outside.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/open-lists-check.mjs   (a fresh `npm run build`)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("lists");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 5);
await Promise.all(Array.from({ length: 30 }, (_, i) => srv.upload({ id: `ol${i}`, title: `Song ${i}`, audio: mp3 })));
const browser = await chromium.launch({ args: ["--mute-audio"] });
const LIST = "[data-radix-popper-content-wrapper] > *", PANEL = "[data-in-page]", FILTER = "[aria-label^=Filters]", SORT = "[aria-label^='Sort by']";
const FIELD = `${PANEL} button[aria-haspopup]`;

for (const [name, size, mobile] of [["phone", { width: 412, height: 860 }, true], ["computer", { width: 1280, height: 800 }, false]]) {
  const ctx = await newContext(browser, { viewport: size, hasTouch: mobile, isMobile: mobile, serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.backdrop", '{"look":"none"}'); });
  const p = await ctx.newPage();
  const box = (s) => p.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { top: r.top, bottom: r.bottom, left: r.left }; }, s);
  const scrollBy = (dy) => p.evaluate((dy) => { const m = document.getElementById("app-main"); (getComputedStyle(m).overflowY === "auto" ? m : document.documentElement).scrollTop += dy; }, dy);
  await p.goto(`${srv.base}/#/library/all`);
  await p.waitForSelector(SORT, { timeout: 20000 });
  await sleep(800);
  const t0 = await box(SORT);
  await scrollBy(t0.top - size.height * 0.45);
  await sleep(300);
  const t = await box(SORT);
  await p.click(SORT);
  await sleep(500);
  const l = await box(LIST);
  check(l && l.top >= t.bottom, `${name}: Sort's list opens downward from the middle of the screen`);
  check(l && l.bottom <= size.height, `${name}: and fits on the screen`);
  await scrollBy(40);
  await sleep(400);
  check(!(await box(LIST)), `${name}: the page scrolls, the list closes`);

  await p.click(FILTER);
  await sleep(400);
  const f1 = await box(FILTER), pn1 = await box(PANEL);
  await scrollBy(-60);
  await sleep(300);
  const f2 = await box(FILTER), pn2 = await box(PANEL);
  check(pn2 && Math.abs((pn2.top - f2.bottom) - (pn1.top - f1.bottom)) < 0.5, `${name}: the Filter panel stays under its button while the page scrolls`);

  await p.click(FIELD);
  await sleep(500);
  const before = await box(LIST);
  const fb = await p.locator(FIELD).boundingBox();
  await p.mouse.move(fb.x + 20, fb.y + fb.height / 2);
  await p.mouse.down();
  await sleep(300);
  const held = await box(LIST);
  check(before && held && Math.abs(held.left - before.left) < 0.5 && Math.abs(held.top - before.top) < 0.5, `${name}: holding the button keeps its open list still`);
  await p.mouse.up();
  await sleep(300);
  if (!(await box(LIST))) { await p.click(FIELD); await sleep(400); }
  await p.keyboard.press("Escape");
  await sleep(300);
  check(!(await box(LIST)) && !!(await box(PANEL)), `${name}: Esc closes the field's list first`);
  await p.keyboard.press("Escape");
  await sleep(300);
  check(!(await box(PANEL)), `${name}: then the panel`);
  await p.click(FILTER);
  await sleep(300);
  await p.mouse.click(size.width - 10, size.height - 10);
  await sleep(300);
  check(!(await box(PANEL)), `${name}: a tap outside closes the panel`);
  check(await p.evaluate(() => !!document.getElementById("app-main")), `${name}: the page is still there`);
  await ctx.close();
}
await browser.close();
finish(srv.stop);
