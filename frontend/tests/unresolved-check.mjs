// LIB-26, LIB-50, LIB-64: Unresolved at computer and phone width: a tap plays, Review in the heart's place, Resolve, Move to Unresolved.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/unresolved-check.mjs [folder for screenshots]
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("unresolved");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
for (const [i, name] of ["One Band - First Song", "Second", "Third", "Fourth"].entries()) {
  const f = path.join(srv.dir, `${name}.mp3`);
  tone(f, 60 + i, 220 + i * 50);
  const form = new FormData();
  form.set("later", "true");
  form.set("files", new Blob([fs.readFileSync(f)]), `${name}.mp3`);
  await fetch(`${srv.base}/library/import`, { method: "POST", body: form });
}
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
for (const phone of [false, true]) {
  const at = phone ? "phone" : "computer";
  for (const it of await srv.items()) if (!it.unresolved) await srv.api("POST", "/library/set-aside", { ids: [it.id] });
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1400, height: 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const A = window.Audio;
    window.__els = [];
    window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
  });
  const go = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await sleep(900); };
  const row = (t) => p.locator("main [role=list]").getByText(t, { exact: true }).first();
  const menuItem = (name) => p.getByRole("menuitem", { name, exact: true }).or(p.getByRole("button", { name, exact: true })).last();
  await p.goto(`${srv.base}/#/library/unresolved`);
  await row("Second").waitFor();
  check(await row("One Band - First Song").count() === 1, `${at}: the whole file name is the title`);
  if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], `unresolved-${at}.png`) });
  check(await p.getByRole("button", { name: /^Favorite / }).count() === (0), `${at}: no heart in the rows`);
  await row("Second").click();
  await sleep(1500);
  check(await p.evaluate(() => window.__els.some((e) => !e.paused && e.currentTime > 0) && location.hash === "#/library/unresolved"), `${at}: a tap plays the track`);
  // The player: its panel on a computer, its sheet on a phone.
  const heart = async () => {
    if (phone) { await p.getByRole("button", { name: "Open Player" }).first().click(); await sleep(900); }
    const n = await p.getByRole("button", { name: /^(Unf|F)avorite$/ }).count();
    if (phone) { await p.goBack(); await sleep(900); }
    return n;
  };
  check((await heart()) === 0, `${at}: no heart in the player either`);
  await p.getByRole("button", { name: "Review Third", exact: true }).click();
  await sleep(1500);
  check(/#\/library\/edit\//.test(await p.evaluate(() => location.hash)), `${at}: Review opens the editor`);
  if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], `editor-${at}.png`) });
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await sleep(2500);
  await go("#/library/unresolved");
  check(await row("Third").count() === 0 && !(await srv.items()).find((t) => t.title === "Third").unresolved, `${at}: saved without a change, it left Unresolved`);
  await p.getByRole("button", { name: "More actions for Fourth" }).click();
  await sleep(500);
  if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], `unresolved-menu-${at}.png`) });
  const entries = (await p.getByRole("menuitem").or(p.getByRole("dialog").getByRole("button")).evaluateAll((all) => all.map((e) => e.getAttribute("aria-label") || e.innerText.trim()))).filter(Boolean);
  check(entries.includes("Resolve") && entries.includes("Review") && entries.includes("Save File") && entries.includes("Delete")
    && !entries.some((t) => /Favorite|Share|Add To$|^Add$|Keep/.test(t)), `${at}: its menu has only what makes sense (${entries.join(", ")})`);
  await menuItem("Resolve").click();
  await sleep(1200);
  check(await row("Fourth").count() === 0, `${at}: Resolve in the row's menu`);
  await go("#/library/all");
  check(await row("Fourth").count() === 1, `${at}: it is in the library`);
  await p.getByRole("button", { name: "More actions for Fourth" }).click();
  await sleep(500);
  if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], `library-menu-${at}.png`) });
  if (at === "computer") await menuItem("More").click();
  await menuItem("Move to Unresolved").click();
  await sleep(1200);
  check(await row("Fourth").count() === 0 && (await srv.items()).find((t) => t.title === "Fourth").unresolved, `${at}: Move to Unresolved in the row's menu`);
  await p.getByRole("button", { name: "More actions for Third" }).click();
  await sleep(500);
  await menuItem("Select").click();
  await sleep(800);
  await p.getByRole("button", { name: "Actions", exact: true }).click();
  await sleep(300);
  await p.getByRole("menuitem", { name: "Move to Unresolved", exact: true }).or(p.getByRole("dialog").getByRole("button", { name: "Move to Unresolved", exact: true })).click();
  await sleep(1200);
  check((await srv.items()).find((t) => t.title === "Third").unresolved, `${at}: and in the selection's Actions`);
  await go("#/library/unresolved");
  await p.getByRole("button", { name: "Resolve All", exact: true }).first().click();
  await sleep(500);
  await p.getByRole("dialog").or(p.getByRole("alertdialog")).getByRole("button", { name: "Resolve All", exact: true }).click();
  await sleep(1500);
  check((await srv.items()).every((t) => !t.unresolved), `${at}: Resolve All empties it`);
  check((await heart()) === 1, `${at}: resolved while it is in the player, the heart is back`);
  await srv.api("POST", "/playback/close", { device: "check" });
  await sleep(800);
  await ctx.close();
}
await browser.close();
finish(() => srv.stop());
