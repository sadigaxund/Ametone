// A track without a picture: the island shows the icon and stays still, and nobody asks for the picture again, also when
// the tabs are switched (PLY-61).
// Usage: AMETONE_PYTHON=<python> [AMETONE_UI_DIR=<build>] node frontend/tests/no-picture-check.mjs
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("no-picture");
let browser;
try {
  const mp3 = path.join(srv.dir, "Bare.mp3");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=300:d=60", "-metadata", "title=Bare", mp3]);
  await srv.upload({ id: "bare", title: "Bare", audio: mp3 });
  browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
  const p = await ctx.newPage();
  let asked = 0;
  p.on("request", (r) => { if (/\/library\/\d+\/cover|\/covers\//.test(r.url())) asked++; });
  await p.goto(`${srv.base}/#/library/all`);
  await p.locator("[data-pick-index]").first().click();
  await p.locator(".island-cover").first().waitFor();
  await sleep(1500);
  // Every change of the picture's place in the island counts as a blink.
  await p.evaluate(() => {
    window.blinks = 0;
    new MutationObserver((m) => { window.blinks += m.length; }).observe(document.querySelector(".island-cover").parentElement, { childList: true, subtree: true });
  });
  const first = asked;
  await sleep(9000);
  check((await p.evaluate(() => window.blinks)) === 0, `the island stays still (${await p.evaluate(() => window.blinks)} changes in 9 s)`);
  check(asked === first, `the picture is not asked for again (${asked - first} times in 9 s)`);
  check(await p.locator(".island-cover svg").first().isVisible() || await p.locator("[data-player-bar] svg").first().isVisible(), "the icon shows");
  for (const width of [390, 1400]) { // on a computer the library's panel and the island take turns
    await p.setViewportSize({ width, height: 800 });
    await sleep(1500);
    const before = asked;
    for (let i = 0; i < 6; i++) for (const h of ["#/import", "#/library/all"]) {
      await p.evaluate((x) => { location.hash = x; }, h);
      await sleep(150);
    }
    await sleep(1200);
    check(asked === before, `${width} px: 12 quick tab switches ask for no picture (${asked - before} requests)`);
  }
} finally {
  await browser?.close();
  await srv.stop();
}
finish();
