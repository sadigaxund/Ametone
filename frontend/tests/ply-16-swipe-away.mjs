// Guard for PLY-16 (docs/spec/player.md): on a phone, swiping the player island to either side closes the player and
// clears the queue. Checks that a press on Play / Pause never starts one, that a short swipe springs back both ways, and
// that a quick flick is enough to the right only.
// Starts its own backend on a throwaway library (needs ffmpeg, a built UI: npm run build) and stops it again.
// Usage: node frontend/tests/ply-16-swipe-away.mjs        Env: PLAYWRIGHT=<path to index.mjs>, AMETONE_PYTHON=<python>
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const be = await startBackend("ply16");
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
try {
  for (const [i, n] of ["One", "Two", "Three"].entries()) {
    const f = path.join(os.tmpdir(), `ametone-guard-ply16-${i}.mp3`);
    tone(f, 30, 300 + i * 100);
    await be.upload({ id: `vid${i}`, title: n, audio: f });
  }
  const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(`${be.base}/#/library`);
  await page.getByText("Two", { exact: true }).first().click();
  const island = page.locator("[data-player-island-bar]");
  await island.waitFor({ timeout: 15000 });
  check(true, "the island shows once a track plays");

  // A pointer swipe (the hook listens to pointer events) from x0 to x1 along the island's middle.
  const swipe = async (fromShare, toShare, onButton = false) => {
    const b = await island.boundingBox(), y = b.y + b.height / 2;
    await page.evaluate(async ({ x0, x1, y, onButton }) => {
      const bar = document.querySelector("[data-player-island-bar]"), el = onButton ? bar.querySelector("[data-no-swipe] button") : bar;
      const fire = (type, x) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1 }));
      fire("pointerdown", x0);
      for (let k = 1; k <= 10; k++) { fire("pointermove", x0 + ((x1 - x0) * k) / 10); await new Promise((r) => setTimeout(r, 16)); }
      fire("pointerup", x1);
    }, { x0: b.x + b.width * fromShare, x1: b.x + b.width * toShare, y, onButton });
    await sleep(700);
  };

  await swipe(0.92, 0.3, true); // a press on Play / Pause that slips: nothing
  check(await island.count() === 1, "a press on Play / Pause that slips does not close the player");
  await swipe(0.1, 0.2); // too short: springs back
  check(await island.count() === 1, "a short swipe springs back and the player stays");
  await swipe(0.7, 0.5); // to the left, quick but under a third
  check(await island.count() === 1, "a quick flick to the left springs back");
  await swipe(0.8, 0.3); // to the left, past a third
  check(await island.count() === 0, "swiping to the left past a third closes the player");
  await page.getByText("Two", { exact: true }).first().click();
  await island.waitFor({ timeout: 15000 });
  await swipe(0.1, 0.9); // left side to the right, past a third of the width
  check(await island.count() === 0, "swiping from the left side to the right closes the player");
  const state = await page.evaluate(() => ({ audioSrc: document.querySelector("audio")?.getAttribute("src") ?? null, bars: document.querySelectorAll('[aria-label="Now playing"]').length }));
  check(state.bars === 0 && !state.audioSrc, `nothing playing and no queue left (${JSON.stringify(state)})`);
  // The queue is gone: reopening the app's player state shows no island on a reload.
  await page.reload();
  await sleep(1500);
  check(await page.locator("[data-player-island-bar]").count() === 0, "after a reload the island does not come back (queue cleared)");
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 3).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
}
finish(() => be.stop());
