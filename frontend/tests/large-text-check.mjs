// A phone's larger Font Size (PHN-40): Browse keeps 3 covers side by side, and no text leaves its card or the screen.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/large-text-check.mjs
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check: say, finish } = reporter();
const check = (ok, text, found) => say(ok, ok || !found ? text : `${text}: ${found}`);
const srv = await startBackend("largetext");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 5, 220);
for (let i = 0; i < 8; i++) await srv.upload({ id: `lt${i}`, title: `A Song With a Rather Long Name ${i}`, artist: `An Artist With a Long Name ${i}`, audio: mp3 });
const { items } = await srv.api("GET", "/library");
await srv.api("POST", "/stats/listen", { track_id: items[0].track_id, seconds: 4300, source: "device", counted: true }).catch(() => {});
const browser = await chromium.launch({ args: ["--mute-audio"] });

/** Texts drawn past the screen, or past the card they are in; a row that scrolls sideways is meant to. */
const outside = () => [...document.querySelectorAll("#app-main *")].flatMap((e) => {
  if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return [];
  for (let u = e; u && u.id !== "app-main"; u = u.parentElement) {
    const o = getComputedStyle(u);
    if (u !== e && /auto|scroll/.test(o.overflowX) && u.scrollWidth > u.clientWidth + 1) return [];
    if (o.visibility === "hidden" || o.opacity === "0") return [];
  }
  const b = e.getBoundingClientRect(), card = e.closest(".bg-surface")?.getBoundingClientRect();
  const over = Math.max(b.right - innerWidth, card ? b.right - card.right : 0);
  return b.width > 1 && b.height > 1 && over > 1 ? [`${e.textContent.trim().slice(0, 40)} (+${Math.round(over)})`] : [];
});

const SIZES = [[360, 1], [360, 1.15], [360, 1.3], [366, 1.15], [384, 1], [412, 1.3]];
await Promise.all([0, 1, 2].map(async (k) => {
  for (const [w, scale] of SIZES.filter((_, i) => i % 3 === k)) {
    const at = `${w} px at ${Math.round(scale * 100)} %`;
    const ctx = await newContext(browser, { viewport: { width: w, height: 800 }, serviceWorkers: "block", hasTouch: true, isMobile: true });
    await ctx.addInitScript((s) => { window.ametoneFontScale = s; localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.stories.daily", "off"); }, scale);
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    // Long numbers, and a month before to compare with.
    await p.route(/\/stats\?/, async (q) => {
      const a = await q.fetch(), j = await a.json();
      await q.fulfill({ response: a, json: { ...j, listening: { ...j.listening, seconds: 455460, prev_seconds: 19560, plays: 12189, prev_plays: 107 } } });
    });
    await p.goto(`${srv.base}/#/library/all`);
    const card = p.locator("section[aria-label=Browse] [data-flip]").first();
    await card.waitFor();
    await p.locator("section[aria-label=Browse]").getByText("Artists").first().click();
    await sleep(300);
    const row = (await card.boundingBox()).width;
    await p.getByRole("button", { name: "Show as a grid" }).click();
    await sleep(500);
    const grid = await p.evaluate(() => { const c = [...document.querySelectorAll("section[aria-label=Browse] [data-flip]")].map((e) => e.getBoundingClientRect()); return { n: c.filter((b) => Math.abs(b.y - c[0].y) < 2).length, w: c[0].width, right: Math.max(...c.map((b) => b.right)) }; });
    check(grid.n === 3 && grid.right <= w, `${at}: Browse shows 3 covers side by side`, JSON.stringify(grid));
    check(Math.abs(grid.w - row) < 1, `${at}: covers are the same size in the row and the grid`, `${row} / ${grid.w}`);
    for (const [view, ready] of [["library/all", "Browse"], ["stats", "Added per Month"], ["download", null], ["settings", null]]) {
      await p.goto(`${srv.base}/#/${view}`);
      if (ready === "Added per Month") await p.getByText(ready).waitFor();
      await sleep(700);
      const out = await p.evaluate(outside);
      check(!out.length, `${at}: ${view.split("/")[0]}, no text past its card`, out.join(" | "));
      if (view !== "stats") continue;
      const cut = await p.evaluate(() => [...document.querySelectorAll("[data-tiles] p, [data-tiles] p span, #app-main b + span")].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => `${e.textContent} (${e.clientWidth}/${e.scrollWidth})`));
      check(!cut.length, `${at}: stats, no word or number of the cards is cut`, cut.join(" | "));
    }
    await ctx.close();
  }
}));
await browser.close();
await srv.stop();
finish();
