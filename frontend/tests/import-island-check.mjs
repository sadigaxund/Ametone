// IMP-13, IMP-14, IMP-61, IMP-86 to IMP-89: Import's island on a phone and a computer, its scrolling, what Save says, the
// file name's place, the music pausing, the tags. Usage: AMETONE_PYTHON=<python> node frontend/tests/import-island-check.mjs [folder]
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const out = process.argv[2];
const srv = await startBackend("island");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "La Cinquantaine - The Golden Wedding Arranged for Violin and Piano.mp3");
tone(mp3, 60, 220);
await srv.upload({ id: "ii1", title: "Song", audio: mp3, original: mp3 });
const id = (await srv.items())[0].id;
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const box = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, r: r.right, y: r.y, b: r.bottom, w: r.width, h: r.height }; });

async function run(phone) {
  const at = phone ? "phone" : "computer";
  const ctx = await newContext(browser, { viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 }, serviceWorkers: "block", ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); window.SC = () => { const m = document.getElementById("app-main"); return getComputedStyle(m).overflowY === "auto" ? m : document.documentElement; }; });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const shot = (n) => out && p.screenshot({ path: path.join(out, `${phone ? "ph" : "pc"}-${n}.png`) });
  await p.goto(`${srv.base}/#/library/all`);
  await p.locator("[data-pick-index] [data-row-main]:visible").first().click();
  await p.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused) || !!document.querySelector('[aria-label="Pause"]'));
  await p.evaluate(() => { location.hash = "#/import"; });
  await sleep(500);
  check(await p.getByRole("region", { name: "Now playing" }).count() === 1, `${at}: nothing open in Import, the player keeps the island`);
  const mine = path.join(srv.dir, `${at} ${path.basename(mp3)}`);
  fs.copyFileSync(mp3, mine);
  await p.locator('input[type="file"]').first().setInputFiles(mine);
  const isl = p.getByRole("region", { name: "Import" }), save = isl.locator("[data-save]");
  await isl.waitFor();
  check(await p.getByRole("region", { name: "Now playing" }).count() === 0 && await p.locator(".island").count() === 1, `${at}: a song open, one island and it is Import's`);
  await p.waitForFunction(() => document.querySelector("[data-save]")?.dataset.state === "idle");
  check(await p.evaluate(() => navigator.mediaSession.playbackState !== "playing"), `${at}: opening a song pauses the music`);
  await sleep(700);
  const first = await box(isl), cards = await p.evaluate(() => [...document.querySelectorAll("#app-main .bg-surface")].map((e) => e.textContent.slice(0, 12)));
  const meta = await box(p.locator("[data-card=metadata]")), fx = await box(p.locator("#app-main .bg-surface", { hasText: "Audio Effects" }).first());
  check(phone ? meta.b < fx.y : meta.r < fx.x && Math.abs(meta.h - fx.h) < 1, `${at}: Metadata comes first${phone ? "" : ", both cards equally high"} (${cards.length} cards)`);
  check(await isl.getByLabel("File name").count() === (phone ? 0 : 1) && await p.locator("[data-card=metadata]").getByLabel("File name").count() === (phone ? 1 : 0), `${at}: the file name is in the ${phone ? "Metadata card" : "island"}`);
  check((await box(isl.getByRole("button", { name: "New" }))).r < (await box(save)).x && (await box(save)).r <= first.r - 4, `${at}: New, then Save, inside the island`);
  await shot("import");
  const long = await p.evaluate(() => { const g = document.querySelector("[data-glide]"); return { long: g.hasAttribute("data-long"), dots: getComputedStyle(g).textOverflow, own: getComputedStyle(document.querySelector('.glide-field input')).color }; });
  check((!phone || long.long) && long.dots === "clip" && / 0\)|transparent/.test(long.own), `${at}: a long name fades out, no dots, drawn once`);
  if (phone) {
    // One finger's worth of scrolling: the island moves as far as the page.
    const y0 = (await box(isl)).y, steps = await p.evaluate(async () => {
      const finger = (type, on) => window.dispatchEvent(new TouchEvent(type, { touches: on ? [new Touch({ identifier: 1, target: document.body })] : [] }));
      finger("touchstart", true);
      const got = [], frame = () => new Promise((r) => requestAnimationFrame(r));
      for (const y of [10, 25, 45]) { SC().scrollTo(0, y); await frame(); await frame(); got.push(document.querySelector(".island").getBoundingClientRect().y); }
      finger("touchend", false);
      return got;
    });
    check(steps.every((y, i) => Math.abs(y - y0 - [10, 25, 45][i]) < 1.5), `phone: it moves out exactly as far as the page (${steps.map((y) => Math.round(y - y0)).join(", ")} for 10, 25, 45)`);
    await sleep(900);
    check((await box(isl)).y >= 843, "phone: left more than half way it goes out");
    await p.evaluate(() => SC().scrollTo(0, 5)); await sleep(250);
    check((await box(isl)).y < y0 + 30, "phone: scrolling up brings it back as far as the page moved");
    await p.evaluate(() => SC().scrollTo(0, 300)); await sleep(500);
    await shot("away");
  }
  await p.evaluate(() => SC().scrollTo(0, 1e6)); await sleep(600);
  const end = await box(isl), last = await p.evaluate(() => Math.max(...[...document.querySelectorAll("#app-main .bg-surface")].map((e) => e.getBoundingClientRect().bottom)));
  const h = phone ? 844 : 860;
  check(Math.abs((end.y - last) - (h - end.b)) < 1.5, `${at}: at the end it is there, the same gap above and below (${(end.y - last).toFixed(1)}, ${(h - end.b).toFixed(1)})`);
  await shot("end");
  await p.evaluate(() => SC().scrollTo(0, 0)); await sleep(500);

  // The cover plays the preview; Save counts from 0, then Saved.
  await isl.getByRole("button", { name: "Play" }).click();
  await isl.getByRole("button", { name: "Pause" }).waitFor();
  check(true, `${at}: the cover plays the preview`);
  const w = (await box(save)).w, seen = [];
  await p.evaluate(() => { window.said = []; const b = document.querySelector("[data-save]"); new MutationObserver(() => { const t = [...b.querySelectorAll(".grid > span")].find((s) => s.getAttribute("aria-hidden") === "false")?.textContent.trim(); if (t !== window.said.at(-1)) window.said.push(t); }).observe(b, { subtree: true, childList: true, characterData: true, attributes: true }); });
  await save.click();
  await p.waitForFunction(() => document.querySelector("[data-save]").dataset.state === "saved", null, { timeout: 20000 });
  seen.push(...await p.evaluate(() => window.said));
  await shot("saved");
  const nums = seen.filter((t) => /^Saving/.test(t)).map((t) => parseInt(t.slice(7)));
  check(nums[0] === 0 && nums.every((n, i) => !i || n >= nums[i - 1]) && seen.at(-1) === "Saved", `${at}: Save counts from 0 up, then Saved (${seen.join(", ")})`);
  check(Math.abs((await box(save)).w - w) < 0.6, `${at}: its width stays`);
  await sleep(4400);
  check(await save.getAttribute("data-state") === "idle", `${at}: then Save again, no percentage left standing`);
  await p.route("**/save?**", (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"detail":"no"}' }));
  await save.click();
  const ow = p.getByRole("button", { name: "Overwrite" });
  if (await ow.waitFor({ timeout: 2500 }).then(() => true, () => false)) await ow.click();
  await p.waitForFunction(() => document.querySelector("[data-save]").dataset.state === "failed");
  check(/Try Again/.test(await save.innerText()), `${at}: a save that failed says Try Again`);
  await p.unroute("**/save?**");

  // The pencil: Cancel and Save, the island goes back to the player afterwards.
  await p.evaluate((id) => { location.hash = `#/library/edit/${id}`; }, id);
  await isl.getByRole("button", { name: "Cancel" }).waitFor();
  await sleep(900);
  const sec = p.locator('section[aria-label="Custom tags"]');
  await sec.getByRole("button", { name: "Add" }).click(); await sleep(250);
  const li = sec.locator("li").last(), one = (await box(li)).h;
  await li.locator("input").first().fill("A very long name for a tag of my own");
  await li.locator("input").nth(1).fill("Calm"); await li.locator("input").nth(1).press("Enter");
  await p.getByRole("combobox", { name: "Genre" }).fill("Jazz"); await p.getByRole("combobox", { name: "Genre" }).press("Enter");
  await p.evaluate(() => document.activeElement?.blur()); await sleep(300);
  const text = await box(li.locator("[data-tag-text]")), row = await box(li);
  check(row.h > one + 8 && text.b <= row.b + 0.5 && text.h > 30, `${at}: a long tag name wraps and the row grows (${Math.round(one)} to ${Math.round(row.h)} px)`);
  const looks = await p.evaluate(() => [...new Set([...document.querySelectorAll("#app-main span:has(> [data-chip-text])")].map((e) => { const c = getComputedStyle(e); return `${c.backgroundColor}|${c.color}|${c.boxShadow}`; }))]);
  check(looks.length === 1, `${at}: every tag looks the same`);
  await li.scrollIntoViewIfNeeded();
  await shot("edit");
  await isl.getByRole("button", { name: "Cancel" }).click();
  await p.getByRole("region", { name: "Import" }).waitFor({ state: "detached" }).catch(() => {});
  check(await p.locator("[data-island=import]").count() === (await p.evaluate(() => location.hash.startsWith("#/import"))) * 1, `${at}: after Cancel the island is the page's own again`);
  await ctx.close();
}
await Promise.all([run(true), run(false)]).catch((e) => check(false, String(e.stack).slice(0, 700)));
await browser.close();
finish(srv.stop);
