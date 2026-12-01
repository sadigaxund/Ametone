// Guard for the LOCKED equal-height rule (AGENTS.md > Frontend > Layout rules). Run manually against a running server
// that serves the built UI:   node frontend/tests/layout-equal-height.mjs [baseUrl]   (default http://localhost:8765)
// Needs ffmpeg (makes a tone to upload) and Playwright (override the import path with PLAYWRIGHT=/abs/path/index.mjs).
import { execSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { chromium } = await import(PW);
const BASE = process.argv[2] ?? "http://localhost:8765";
const TONE = path.join(os.tmpdir(), "youtify-guard-tone.mp3");
execSync(`ffmpeg -y -loglevel error -f lavfi -i "sine=frequency=330:duration=30" -b:a 64k "${TONE}"`);

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failures++; };
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

async function start(viewport) {
  const ctx = await browser.newContext({ viewport });
  // The daily stories open full screen on the first visit of the day and would cover the page.
  await ctx.addInitScript(() => localStorage.setItem("youtify.stories.seen", new Date().toLocaleDateString("en-CA")));
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/download`);
  await page.locator('input[type=file][accept^="audio/*"]').setInputFiles(TONE);
  await page.getByRole("button", { name: "Play preview" }).click();
  await page.getByRole("button", { name: "Pause preview" }).waitFor({ timeout: 30000 });
  return { ctx, page };
}

const real = (page) => page.locator('[data-card="metadata"] section[aria-label="Custom tags"] input[aria-label="Tag key"]').count();
async function tagsTo(page, n) {
  while ((await real(page)) < n) {
    await page.locator('[data-card="metadata"]').getByRole("button", { name: "Add", exact: true }).click();
  }
}
const ROW = 40; // one custom-tag row incl. its gap, px
const m = (page) => page.evaluate(() => {
  const h = (s) => document.querySelector(`[data-card="${s}"]`).getBoundingClientRect().height;
  const f = document.querySelector("[data-filler]");
  // Rows that do not fit wrap into a clipped second column: count only the ones inside the box.
  const shown = f ? [...f.querySelectorAll("li")].filter((li) => { const r = li.getBoundingClientRect(), b = f.getBoundingClientRect(); return r.left < b.right && r.bottom <= b.bottom + 0.5; }) : [];
  const rows = shown.length;
  const last = shown.pop();
  const blank = f && last ? f.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom : f ? f.clientHeight : 0;
  return { fx: h("effects"), md: h("metadata"), fillers: Math.max(0, rows), blank, overflowX: document.documentElement.scrollWidth > innerWidth };
});
const tab = (page, name) => page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();

// ---- 1280: the effects card is the taller one -> Metadata fills the gap with empty rows, then 6 tags make Metadata taller
{
  const { ctx, page } = await start({ width: 1280, height: 900 });
  await tagsTo(page, 1);
  for (const t of ["Tone", "Enhance", "Space", "Speed", "Output"]) {
    await tab(page, t);
    await page.waitForTimeout(150);
    const a = await m(page);
    check(Math.abs(a.fx - a.md) <= 1, `${t} tab, 1 tag: effects ${a.fx.toFixed(1)} == metadata ${a.md.toFixed(1)} (+-1)`);
  }
  await tab(page, "Space");
  const b = await m(page);
  check(b.fillers >= 1, `Space tab: Metadata shows ${b.fillers} empty filler rows`);
  check(b.blank < ROW, `Space tab: blank area under the last row is under one row (${b.blank.toFixed(1)}px < ${ROW})`);
  await tagsTo(page, 8);
  const c = await m(page);
  check(Math.abs(c.fx - c.md) <= 1, `8 tags: effects ${c.fx.toFixed(1)} == metadata ${c.md.toFixed(1)} (+-1)`);
  check(c.md > b.md + 100 && c.fillers === 0, `8 tags: Metadata sets the height (${b.md.toFixed(1)} -> ${c.md.toFixed(1)}), no filler rows`);
  check((await real(page)) === 8, "8 real custom-tag rows, none scrolling");
  await ctx.close();
}

// ---- 360: stacked, no horizontal overflow on any tab
{
  const { ctx, page } = await start({ width: 360, height: 780 });
  for (const t of ["Tone", "Enhance", "Space", "Speed", "Output"]) {
    await tab(page, t);
    const d = await m(page);
    check(!d.overflowX, `360px ${t}: no horizontal page overflow`);
  }
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
