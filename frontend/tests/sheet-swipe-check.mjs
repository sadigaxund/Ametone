// A bottom sheet let go in a quick swipe goes on at the finger's speed (PLY-68): the player, Study and a menu, on a slowed
// page; a slow, short drag springs back.
// Usage: AMETONE_PYTHON=<python> [AMETONE_UI_DIR=<build>] node frontend/tests/sheet-swipe-check.mjs
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("sheet-swipe");
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60);
await srv.upload({ id: "one", title: "One", audio: mp3 });
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
try {
  for (const what of ["player", "study", "menu"]) {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await ctx.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")); });
    const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), sheet = p.getByRole("dialog");
    p.setDefaultTimeout(8000);
    const open = async () => {
      if (what === "menu") await p.getByRole("button", { name: "More actions for One" }).click();
      else if (what === "study") await p.getByRole("button", { name: /full|expand|big|whole/i }).first().click();
      else await p.getByRole("button", { name: "Open Player" }).first().click();
      await sheet.waitFor();
      await sleep(700);
    };
    await p.goto(`${srv.base}/#/${what === "study" ? "study" : "library/all"}`);
    await sleep(1000);
    if (what === "player") { await p.locator("[data-pick-index]").first().click(); await sleep(1000); }
    await open();
    await p.evaluate(() => {
      addEventListener("pointerup", (e) => { if (e.isTrusted) window.up = performance.now(); }, true);
      const f = () => { const d = document.querySelector("[role=dialog]"); window.at?.push([performance.now(), d ? d.getBoundingClientRect().top : 9999]); requestAnimationFrame(f); };
      f();
    });
    const swipe = async (step, n, wait) => {
      const box = await sheet.boundingBox(), y = box.y + (what === "menu" ? 20 : 120);
      const touch = (type, to) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 195, y: to }] });
      await p.evaluate(() => { window.at = []; });
      await touch("touchStart", y);
      for (let i = 1; i <= n; i++) { await sleep(wait); await touch("touchMove", y + i * step); }
      await touch("touchEnd");
      await sleep(900);
      return p.evaluate(() => window.at.map(([t, y]) => [t - window.up, y]));
    };
    await swipe(4, 10, 40);
    check(await sheet.isVisible() && (await sheet.boundingBox()).y < 844, `${what}: a slow, short drag springs back`);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const at = await swipe(24, 7, 14), top = at.filter(([t]) => t <= 0).at(-1)[1];
    const still = at.find(([t, y]) => t > 0 && y > top + 12)?.[0] ?? 9999;
    // Against the page's own pace: a slowed page paints Study's whole-window picture in 60 ms a frame, dragged or not.
    const gaps = at.filter(([, y]) => y < 844).map(([t], i, a) => t - (a[i - 1]?.[0] ?? t)).slice(1).sort((a, b) => a - b), frame = Math.max(25, gaps[gaps.length >> 1]);
    check(still < 2 * frame, `${what}: it moves on ${Math.round(still)} ms after the finger lets go (a frame is ${Math.round(frame)} ms)`);
    check(await sheet.count() === 0, `${what}: and closes`);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await open();
    check(await sheet.isVisible() && (await sheet.boundingBox()).y < 700, `${what}: it opens again`);
    await ctx.close();
  }
} finally {
  await browser.close();
  await srv.stop();
}
finish();
