// SRV-34: a page that stays open while its server restarts as a newer version shows what is new, without being opened again.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/server-update-check.mjs   (a fresh `npm run build`)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone, until } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("server-update");
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 5);
await srv.upload({ id: "u1", title: "Song 1", artist: "Iris Malo", audio: mp3 });
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
  const p = await ctx.newPage();
  let old = true, asked = 0;
  await p.route(/\/config(\?|$)/, async (route) => {
    asked++;
    const r = await route.fetch().catch(() => null);
    if (!r) return route.abort();
    const c = await r.json();
    await route.fulfill({ response: r, json: old ? { ...c, version: "2026.12.1", features: c.features.filter((f) => f !== "kept-groups" && f !== "details") } : c });
  });
  await p.goto(`${srv.base}/#/library/all`);
  const tile = p.getByRole("button", { name: "New Album" });
  await p.getByRole("button", { name: "More actions for Song 1" }).waitFor();
  await sleep(1000);
  check((await tile.count()) === 0, "an older server: no New Album tile");
  const before = asked;
  await srv.down();
  old = false;
  await srv.back();
  check(await until(async () => (await tile.count()) === 1, 20000), "the server came back newer: the tile is there");
  await p.getByRole("button", { name: "More actions for Song 1" }).click();
  check(await until(() => p.getByRole("dialog").getByRole("button", { name: "Search Details" }).isVisible(), 5000), "and Search Details in a song's menu");
  await sleep(1500);
  check(asked - before <= 4, `it asks once per connection, not over and over (${asked - before})`);
} catch (e) {
  check(false, String(e).slice(0, 400));
}
finish(async () => { await browser.close(); await srv.stop(); });
