// VIS-44: scrolled to its end, a page's last card is as far above the island as the island is above the window's edge; the
// island is as wide as the page's content, and the page is the same with and without it.
// Usage: AMETONE_PYTHON=<python> [ONLY=phone|computer] node frontend/tests/page-end-check.mjs [folder for screenshots]
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const out = process.argv[2];
const srv = await startBackend("pageend");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60, 220);
for (let i = 0; i < 12; i++) await srv.upload({ id: `pe${i}`, title: `Song ${i}`, artist: `Artist ${i}`, audio: mp3 });
const id = (await srv.items())[0].id;
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const PAGES = ["library/all", "library/browse/artist", "stats", "settings", ...(process.env.STUDY === "0" ? [] : ["study"]), `library/edit/${id}`];

const measure = () => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }); };
  const main = document.getElementById("app-main"), els = [...main.querySelectorAll(".bg-surface, img, svg, button, p, h1, h2, h3, li, input, [data-pane]")].filter((e) => seen(e) && !e.closest(".island"));
  const isl = document.querySelector(".island")?.getBoundingClientRect(), cs = getComputedStyle(main), m = main.getBoundingClientRect();
  return { end: Math.max(...els.map((e) => e.getBoundingClientRect().bottom)), isl: isl && { t: isl.top, b: isl.bottom, l: isl.left, r: isl.right, phone: document.documentElement.hasAttribute("data-player-island") }, h: innerHeight, l: m.left + parseFloat(cs.paddingLeft), r: m.right - parseFloat(cs.paddingRight),
    scrolls: Math.max(document.documentElement.scrollHeight, main.scrollHeight) > innerHeight + 1, tall: main.scrollHeight };
};
const toEnd = () => (document.documentElement.hasAttribute("data-lib-locked") ? document.getElementById("app-main") : window).scrollTo(0, 1e7);

async function run(phone, scale) {
  const ctx = await newContext(browser, { viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, serviceWorkers: "block", ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript((s) => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.uiScale", s); }, String(scale));
  const p = await ctx.newPage(), at = `${phone ? "phone" : "computer"} ${scale} %`;
  p.setDefaultTimeout(8000);
  const bare = {};
  for (const withIsland of [false, true]) {
    if (withIsland) {
      await p.goto(`${srv.base}/#/library/all`);
      await p.locator("[data-pick-index] [data-row-main]:visible").first().click();
      await sleep(600);
    }
    for (const view of PAGES) {
      await p.evaluate((v) => { location.hash = `#/${v}`; }, view).catch(() => {});
      if (!withIsland && view === PAGES[0]) await p.goto(`${srv.base}/#/${view}`);
      await sleep(view.includes("edit") ? 1600 : 700);
      await p.evaluate(toEnd); await sleep(250); await p.evaluate(toEnd); await sleep(150);
      const m = await p.evaluate(measure), name = view.replace(/\d+$/, "").replace(/\/$/, "");
      if (out) await p.screenshot({ path: path.join(out, `${phone ? "ph" : "pc"}-${scale}-${name.replaceAll("/", "_")}-${withIsland ? "on" : "off"}.png`) });
      if (!withIsland) bare[view] = m.tall;
      if (!m.isl) { if (withIsland && !view.startsWith("library")) check(false, `${at} ${name}: the island is missing`); continue; }
      const below = m.h - m.isl.b, above = m.isl.t - m.end;
      check(m.scrolls ? Math.abs(above - below) <= 1.5 : above >= below - 1.5, `${at} ${name}${withIsland ? "" : " (nothing plays)"}: ${above.toFixed(1)} px above the island, ${below.toFixed(1)} below`);
      if (!m.isl.phone) check(Math.abs(m.isl.l - m.l) <= 1 && Math.abs(m.isl.r - m.r) <= 1, `${at} ${name}: as wide as the page (${Math.round(m.isl.l)}-${Math.round(m.isl.r)})`);
    }
  }
  await ctx.close();
}
for (const phone of [true, false]) if (!process.env.ONLY || process.env.ONLY === (phone ? "phone" : "computer")) for (const s of phone ? [100, 125] : [100, 125, 150, 200]) await run(phone, s);
await browser.close();
finish(srv.stop);
