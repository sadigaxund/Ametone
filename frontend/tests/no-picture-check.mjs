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
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", mp3, "-c", "copy", "-metadata", "title=Bare Too", path.join(srv.dir, "b.mp3")]);
  await srv.upload({ id: "bare2", title: "Bare Too", audio: path.join(srv.dir, "b.mp3") });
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
  // Browse (LIB-53): a group without a picture shows its icon in the first frame on the way back, and asks for nothing.
  await p.goto(`${srv.base}/#/library/browse/artist`);
  const tile = p.locator("[data-flip='Tester']").first();
  await tile.waitFor();
  await sleep(1500);
  for (const where of ["#/library/all", "#/study"]) {
    await p.evaluate((h) => { location.hash = h; }, where);
    await sleep(500);
    const was = asked;
    const empty = await p.evaluate(async () => {
      history.back();
      let bare = 0, seen = 0;
      const end = performance.now() + 1200;
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame);
        const t = document.querySelector("[data-flip='Tester'] > :first-child");
        if (!t) continue;
        seen++;
        if (!t.querySelector("svg") || t.querySelector("img")) bare++;
      }
      return [bare, seen];
    });
    check(empty[1] > 10 && empty[0] === 0 && asked === was, `back from ${where}: ${empty[0]} of ${empty[1]} frames without the icon, ${asked - was} requests`);
  }
  // The player on another page meets a song whose picture nobody asked for yet: no broken picture shows, and what one size
  // told holds for all.
  await p.setViewportSize({ width: 390, height: 800 });
  await p.route(/\/library(\?|$)/, async (r) => { const x = await r.fetch(), j = await x.json(); j.items?.forEach((i) => { delete i.cover_hash; }); await r.fulfill({ response: x, json: j }); });
  await p.route(/\/cover\?/, async (r) => { await sleep(150); await r.continue().catch(() => {}); });
  await p.goto(`${srv.base}/#/library/all`);
  await p.reload();
  await p.locator("[data-pick-index]").first().click();
  await sleep(1200);
  await p.goto(`${srv.base}/#/import`);
  await p.reload();
  await p.getByRole("button", { name: "Open Player" }).first().waitFor();
  await p.evaluate(() => {
    window.bad = 0;
    const f = () => { for (const i of document.querySelectorAll("img[data-whole-cover]")) if (!i.naturalWidth && getComputedStyle(i).visibility !== "hidden") window.bad++; requestAnimationFrame(f); };
    f();
  });
  await p.getByRole("button", { name: "Open Player" }).first().click();
  await sleep(800);
  await p.getByRole("dialog").getByRole("button", { name: /^Next/ }).click();
  await sleep(1200);
  check((await p.evaluate(() => window.bad)) === 0, `the big player never shows a picture that is not there (${await p.evaluate(() => window.bad)} frames)`);
  const [size, big] = await p.evaluate(() => [performance.getEntriesByType("resource").filter((e) => /\/cover\?/.test(e.name)).length, document.querySelectorAll("[role=dialog] img[data-whole-cover]").length]);
  check(big === 0, `it shows the icon (${size} requests)`);
  await p.keyboard.press("Escape");
  await p.unrouteAll({ behavior: "ignoreErrors" });
  // A shared page: its row and header ask at most once.
  const shared = await p.evaluate(async () => {
    const key = (await (await fetch("/library")).json()).items.find((i) => i.title === "Bare").track_id;
    const r = await fetch("/shares", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "track", ref: key, title: "Bare Link", duration: "7d" }) });
    return r.json();
  });
  const g = await ctx.newPage();
  let guest = 0;
  g.on("request", (r) => { if (/api\/cover/.test(r.url())) guest++; });
  await g.goto(`${srv.base}/share/${shared.token}/`);
  await g.getByRole("list", { name: "Tracks" }).getByText("Bare", { exact: true }).first().waitFor();
  await sleep(1500);
  const once = guest;
  await g.getByRole("list", { name: "Tracks" }).getByText("Bare", { exact: true }).first().click();
  await sleep(1500);
  check(await g.getByRole("list", { name: "Tracks" }).locator("svg").first().isVisible() && once <= 4, `a shared page shows the icon (${once} requests, ${guest - once} more while it plays)`);
} finally {
  await browser?.close();
  await srv.stop();
}
finish();
