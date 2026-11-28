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
const PRESETS = ["Classical", "Electronic", "Rock", "Pop", "Jazz", "Acoustic", "Bass Boost"];
const ROW = 32; // h-8 mix row, px
const GAP = 4; // gap-1

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

async function start(viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#/download`);
  await page.locator('input[type=file][accept^="audio/*"]').setInputFiles(TONE);
  await page.getByRole("button", { name: "Play preview" }).click();
  await page.getByRole("button", { name: "Pause preview" }).waitFor({ timeout: 30000 });
  return { ctx, page };
}

const mixCount = (page) => page.getByRole("button", { name: /^Play mix:/ }).count();
async function mixesTo(page, n) {
  for (let i = 0; (await mixCount(page)) < n; i++) {
    await page.getByRole("combobox", { name: "EQ preset", exact: true }).click();
    await page.getByRole("option", { name: PRESETS[i], exact: true }).click();
    await page.waitForFunction(
      (want) => document.querySelectorAll('button[aria-label^="Play mix:"]').length >= want, Math.min(n, i + 2), { timeout: 30000 },
    );
  }
}
async function tagsTo(page, n) {
  while ((await page.locator('[data-card="metadata"] input[aria-label="Tag key"]').count()) < n) {
    await page.locator('[data-card="metadata"]').getByRole("button", { name: "Add", exact: true }).click();
  }
}
const m = (page) => page.evaluate(() => {
  const h = (s) => document.querySelector(`[data-card="${s}"]`).getBoundingClientRect().height;
  const list = document.querySelector("[data-mixes]");
  const row = document.querySelector("[data-mix-row]");
  return {
    fx: h("effects"), md: h("metadata"),
    scrollH: list?.scrollHeight ?? 0, clientH: list?.clientHeight ?? 0, rowH: row?.getBoundingClientRect().height ?? 0,
  };
});

// ---- 1280: 1 tag / 2 mixes, then 7 mixes, then 4 tags
{
  const { ctx, page } = await start({ width: 1280, height: 800 });
  await tagsTo(page, 1);
  await mixesTo(page, 2);
  const a = await m(page);
  check(Math.abs(a.fx - a.md) <= 1, `1 tag / 2 mixes: effects ${a.fx.toFixed(1)} == metadata ${a.md.toFixed(1)} (+-1)`);
  check(a.clientH >= 3 * ROW + 2 * GAP - 1, `mixes list shows at least 3 rows (${a.clientH}px >= ${3 * ROW + 2 * GAP})`);

  await mixesTo(page, 7);
  const b = await m(page);
  check(Math.abs(b.fx - b.md) <= 1, `7 mixes: effects ${b.fx.toFixed(1)} == metadata ${b.md.toFixed(1)} (+-1)`);
  check(b.scrollH > b.clientH, `7 mixes: list scrolls inside (scrollHeight ${b.scrollH} > clientHeight ${b.clientH})`);
  check(Math.abs(b.rowH - a.rowH) <= 1 && Math.abs(b.md - a.md) <= 1, `7 mixes: row height unchanged (${a.rowH} -> ${b.rowH}, card ${a.md.toFixed(1)} -> ${b.md.toFixed(1)})`);

  await tagsTo(page, 4);
  const c = await m(page);
  check(c.md > b.md + 40, `4 tags: the row grew (${b.md.toFixed(1)} -> ${c.md.toFixed(1)})`);
  check(Math.abs(c.fx - c.md) <= 1, `4 tags: effects ${c.fx.toFixed(1)} == metadata ${c.md.toFixed(1)} (+-1)`);
  await ctx.close();
}

// ---- 360: stacked, mixes list capped at 5 rows
{
  const { ctx, page } = await start({ width: 360, height: 780 });
  await mixesTo(page, 7);
  const d = await m(page);
  check(d.clientH <= 5 * ROW + 4 * GAP + 1 && d.scrollH > d.clientH, `360px: mixes list max 5 rows and scrolls (client ${d.clientH}px <= ${5 * ROW + 4 * GAP}, scroll ${d.scrollH}px)`);
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
