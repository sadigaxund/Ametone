// Guard for PLY-15 (docs/spec/player.md): when the list runs out by itself (no next track, no loop) the player closes:
// the island goes away and nothing stays queued. Plays the last track of a library list to its end (2 s tracks),
// and checks that the island is still there while a next track exists.
// Starts its own backend on a throwaway library (needs ffmpeg, a built UI: npm run build) and stops it again.
// Usage: node frontend/tests/ply-15-close-at-end.mjs        Env: PLAYWRIGHT=<path to index.mjs>, AMETONE_PYTHON=<python>
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const be = await startBackend("ply15");
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
try {
  for (const [i, n] of ["First", "Second"].entries()) {
    const f = path.join(os.tmpdir(), `ametone-guard-ply15-${i}.mp3`);
    tone(f, 2, 300 + i * 100);
    await be.upload({ id: `vid${i}`, title: n, audio: f });
    await sleep(1100); // distinct updated_at: the list order is stable
  }
  const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${be.base}/#/library`);
  await page.getByText("First", { exact: true }).first().waitFor();
  // The default sort puts the newest first: Second, then First. Start the list at its second row: First is the last.
  const bar = page.locator("[data-player-island-bar]");
  const rows = await page.getByText(/^(First|Second)$/).allTextContents();
  const last = rows[rows.length - 1];
  const first = rows[0];
  check(rows.length === 2, `two tracks listed (${rows.join(", ")})`);

  // Play the first row: a next track exists, so the bar must still be there after the 2 s track ends.
  await page.getByText(first, { exact: true }).first().click();
  await bar.first().waitFor({ timeout: 15000 });
  // The 2 s track ends: the next one starts, and the island follows it (poll: it is only there for about 2 s).
  let next = false;
  for (let t0 = Date.now(); Date.now() - t0 < 10000 && !next; await sleep(100)) {
    next = await page.evaluate((n) => (document.querySelector("[data-player-island-bar]")?.textContent ?? "").includes(n), last);
  }
  check(next, `after "${first}" ended, the island follows to the next track "${last}"`);

  // Now the last track plays to its end: the list is out, the player closes.
  const t0 = Date.now();
  let gone = false;
  while (Date.now() - t0 < 15000 && !gone) { gone = (await bar.count()) === 0; await sleep(300); }
  check(gone, `the player closes when the last track ends (${Date.now() - t0} ms)`);
  const left = await page.evaluate(() => ({ src: document.querySelector("audio")?.getAttribute("src") ?? null, region: document.querySelectorAll('[aria-label="Now playing"]').length }));
  check(!left.src && left.region === 0, `no track and nothing queued (${JSON.stringify(left)})`);
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 3).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
}
finish(() => be.stop());
