// PLY-60: the player's ⋮ for a Music Folder file beside a server: Go to Album only when the server has that album.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; AMETONE_PYTHON=<python> node frontend/tests/player-menu-phone-check.mjs <dir>
import path from "node:path";
import { faultyProxy, loadPlaywright, reporter, serveDir, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const site = await serveDir(process.argv[2]), srv = await startBackend("menu-phone"), net = await faultyProxy(srv.base);
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 30);
await srv.upload({ id: "m1", title: "On The Server", audio: mp3 });
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
for (const phone of [true, false]) {
  await srv.api("PATCH", `/library/${(await srv.items())[0].id}`, { album: "Another Album" });
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 800 } : { width: 1280, height: 800 }, hasTouch: phone, isMobile: phone });
  await ctx.addInitScript((base) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", addresses: [base] }));
    const f = { uri: "content://f/a.mp3", rel: "a.mp3", name: "a.mp3", title: "Only On My Phone", artist: "Tester", album: "My Demo Tape", size: 3e6, modified: 1.7e12, duration: 180 };
    globalThis.Capacitor = { convertFileSrc: (u) => u, isNativePlatform: () => true, Plugins: {
      AmetoneLibrary: { pickFolder: async () => ({ uri: "content://f", name: "Music", kept: true }), access: async () => ({ read: true, write: true }), scan: async () => ({ files: [f] }), forget: async () => {} },
      AmetonePlayback: new Proxy({}, { get: () => async () => ({}) }),
    } };
  }, net.base);
  const p = await ctx.newPage(), who = phone ? "phone" : "computer";
  p.setDefaultTimeout(9000);
  await p.goto(`${site}/#/settings`);
  await p.getByRole("button", { name: "Choose Folder" }).first().click();
  await sleep(2000);
  await p.getByRole("button", { name: "Add", exact: true }).first().click().catch(() => {});
  let h = 0x811c9dc5;
  for (const c of "content://f") h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  const folder = `${site}/#/library/folder/${(h >>> 0).toString(36).padStart(7, "0")}`;
  const album = async () => {
    await p.goto(folder);
    await p.reload();
    await p.locator("[data-pick-index] [data-row-main]").filter({ hasText: "Only On My Phone" }).first().click();
    await sleep(900);
    if (phone) { await p.evaluate(() => document.querySelector("button[aria-label='Open Player']").click()); await sleep(900); }
    await p.locator('button[aria-label="More for this track"]').last().click();
    await sleep(600);
    return p.evaluate(() => { const e = [...document.querySelectorAll("[role=menuitem],[role=dialog] button")].filter((x) => x.textContent.trim() === "Go to Album").pop(); return !e ? "none" : e.disabled || e.getAttribute("aria-disabled") === "true" ? "grey" : "on"; });
  };
  check((await album()) === "grey", `${who}: the server has no such album, Go to Album is greyed`);
  await srv.api("PATCH", `/library/${(await srv.items())[0].id}`, { album: "My Demo Tape" });
  check((await album()) === "on", `${who}: the server has it, Go to Album works`);
  await ctx.close();
}
await browser.close();
finish(srv.stop);
