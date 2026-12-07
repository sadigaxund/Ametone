// Guard for LIB-21 (docs/spec/library.md): the default sort puts new and newly edited tracks first. Uploads three
// tracks (oldest first), edits the OLDEST one's title (PATCH /library/<id>), then checks the Library list's first row
// is the edited track, and that a newly added track goes to the top again.
// Starts its own backend on a throwaway library (needs ffmpeg, a built UI: npm run build) and stops it again.
// Usage: node frontend/tests/lib-21-default-sort.mjs        Env: PLAYWRIGHT=<path to index.mjs>, AMETONE_PYTHON=<python>
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const be = await startBackend("lib21");
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  const f = path.join(os.tmpdir(), "ametone-guard-lib21.mp3");
  tone(f, 2);
  const add = async (n) => { await be.upload({ id: `vid${n}`, title: n, audio: f }); await sleep(1300); }; // updated_at moves in seconds
  for (const n of ["Alpha", "Bravo", "Charlie"]) await add(n);
  const byTitle = async (t) => (await be.items()).find((i) => i.title === t);

  const ctx = await newContext(browser, { viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const firstRow = async () => {
    await page.goto(`${be.base}/#/library`);
    await page.reload();
    await page.getByText(/^(Alpha|Bravo|Charlie|Delta|Alpha Edited)$/).first().waitFor({ timeout: 15000 });
    return page.getByText(/^(Alpha|Bravo|Charlie|Delta|Alpha Edited)$/).evaluateAll((els) => els.map((e) => e.textContent));
  };

  let rows = await firstRow();
  check(rows.join(",") === "Charlie,Bravo,Alpha", `new tracks first: ${rows.join(", ")}`);

  const alpha = await byTitle("Alpha");
  await be.api("PATCH", `/library/${alpha.id}`, { title: "Alpha Edited" });
  rows = await firstRow();
  check(rows[0] === "Alpha Edited", `the newly edited (oldest) track is the first row: ${rows.join(", ")}`);
  check(rows.join(",") === "Alpha Edited,Charlie,Bravo", `the others keep their order behind it: ${rows.join(", ")}`);

  await sleep(1300);
  await be.upload({ id: "vidDelta", title: "Delta", audio: f });
  rows = await firstRow();
  check(rows[0] === "Delta", `a newly added track goes first again: ${rows.join(", ")}`);
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 3).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
}
finish(() => be.stop());
