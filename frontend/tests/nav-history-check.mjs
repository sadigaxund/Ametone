// Guard for docs/spec/navigation.md (NAV-1 to NAV-6): the browser's Back, Forward and reload, at computer and phone
// width. Edit from a list, then Back, Forward, a reload, Cancel, Save; a review; a list opened from Stats; sheets.
// Starts its own backend on a throwaway library (needs ffmpeg, a built UI: npm run build) and stops it again.
// Usage: node frontend/tests/nav-history-check.mjs        Env: PLAYWRIGHT=<path to index.mjs>, AMETONE_PYTHON=<python>, BROWSER=firefox
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const pw = await loadPlaywright();
const { check, finish } = reporter();
const be = await startBackend("nav");
const firefox = process.env.BROWSER === "firefox";
const browser = await (firefox ? pw.firefox.launch() : pw.chromium.launch({ args: ["--mute-audio"] }));
const TITLES = ["Song One", "Song Two", "Song Three"];

async function run(name, opts) {
  const ctx = await newContext(browser, opts);
  await ctx.addInitScript(() => localStorage.setItem("ametone.shared", "off"));
  const page = await ctx.newPage();
  const asked = [];
  let stay = true;
  page.on("dialog", (d) => { asked.push(d.type()); void (stay ? d.dismiss() : d.accept()); });
  const say = (ok, msg) => check(ok, `${name}: ${msg}`);
  const at = () => page.evaluate(() => location.hash);
  const steps = () => page.evaluate(() => history.length);
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  const save = page.getByRole("button", { name: "Save", exact: true });
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (await fn().catch(() => false)) return true; await sleep(100); } return false; };
  const onList = () => until(async () => (await at()) === "#/library/favorites" && (await page.getByText("Song Two", { exact: true }).first().isVisible()));
  const inEditor = (id, want) => until(async () => (await at()) === `#/library/edit/${id}` && (await title.isVisible()) && (await title.inputValue()) === want && (await save.isEnabled()));
  const menu = async (t) => {
    await page.getByRole("button", { name: `More actions for ${t}` }).or(page.getByRole("button", { name: new RegExp(`(More|Actions).*${t}`, "i") })).first().click();
  };
  const edit = async (t) => {
    await menu(t);
    await page.getByRole("menuitem", { name: "Edit", exact: true }).or(page.getByRole("button", { name: "Edit", exact: true })).first().click();
  };
  const items = Object.fromEntries((await be.items()).map((x) => [x.title, x.id]));
  const two = items["Song Two"], one = items["Song One"];

  await page.goto(`${be.base}/#/stats`);
  await sleep(800);
  await page.evaluate(() => { location.hash = "#/library/favorites"; });
  say(await onList(), "the list opens");
  const n0 = await steps();

  await edit("Song Two");
  say(await inEditor(two, "Song Two"), `Edit opens the track at its own address (${await at()})`);
  say((await steps()) === n0 + 1, `Edit is one step (${(await steps()) - n0})`);
  await page.goBack();
  say(await onList(), "Back shows the list");
  await page.goForward();
  say(await inEditor(two, "Song Two"), "Forward shows the editor again");
  await page.reload();
  say(await inEditor(two, "Song Two"), "a reload opens the same track");
  say(asked.length === 0, "a reload without changes does not ask");

  await title.fill("Song Two Typed");
  await page.goBack();
  say(await onList(), "Back with changes shows the list");
  if (opts.viewport.width > 600) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Import" }).click();
    say(await inEditor(two, "Song Two Typed"), "the Import tab goes back to the open track, its typed title kept");
  } else {
    await page.goForward();
    say(await inEditor(two, "Song Two Typed"), "Forward goes back to the open track, its typed title kept");
  }
  await page.evaluate(() => setTimeout(() => location.reload(), 0)); // dismissed: the page stays
  await sleep(1500);
  say(asked.includes("beforeunload"), "a reload with changes asks first");
  say((await title.inputValue()) === "Song Two Typed", "staying keeps what was typed");

  // Another track while this one has changes.
  await page.evaluate(() => { location.hash = "#/library/favorites"; });
  await onList();
  await edit("Song One");
  const ask = page.getByText("Discard your changes?");
  say(await until(() => ask.isVisible()), "Edit on another track asks about the changes");
  await page.getByRole("button", { name: "Keep Editing" }).click();
  say(await inEditor(two, "Song Two Typed"), "Keep Editing goes back to the open track");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  say(await onList(), "Cancel goes to the list");
  await page.goForward().catch(() => {});
  await page.goBack().catch(() => {});

  // Cancel and Save leave no editor behind.
  await page.evaluate(() => { location.hash = "#/settings"; });
  await sleep(300);
  await page.evaluate(() => { location.hash = "#/library/favorites"; });
  await onList();
  await edit("Song Two");
  await inEditor(two, "Song Two");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  say(await onList(), "Cancel without changes goes to the list");
  await page.goBack();
  say(await until(async () => (await at()) === "#/settings"), `Back after Cancel is what was before the list (${await at()})`);
  await page.goForward();
  await onList();
  await edit("Song Two");
  await inEditor(two, "Song Two");
  await page.getByLabel("Year", { exact: true }).first().fill(String(1990 + Math.floor(Math.random() * 30)));
  await save.click();
  say(await onList(), "Save goes to the list");
  await page.goBack();
  say(await until(async () => (await at()) === "#/settings"), `Back after Save is what was before the list (${await at()})`);
  say(asked.filter((x) => x !== "beforeunload").length === 0, "no other browser question");

  // Review One by One: each next track takes the place of the one before.
  await page.evaluate(() => { location.hash = "#/library/unresolved"; });
  const onUnresolved = () => until(async () => (await at()) === "#/library/unresolved" && (await page.getByText("Wait One", { exact: true }).first().isVisible()));
  say(await onUnresolved(), "Unresolved shows the tracks set aside");
  const r0 = await steps();
  await menu("Wait One");
  await page.getByRole("menuitem", { name: "Select", exact: true }).or(page.getByRole("button", { name: "Select", exact: true })).first().click();
  await sleep(800);
  await page.getByText("Wait Two", { exact: true }).first().click();
  await sleep(300);
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Review One by One" }).click();
  say(await until(() => page.getByText("Reviewing 1 of 2").isVisible()), "a review starts");
  const first = await at();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  say(await until(async () => (await page.getByText("Reviewing 2 of 2").isVisible()) && (await at()) !== first), "Skip shows the next track at its own address");
  say((await steps()) <= r0 + 1, `the review is one step (${(await steps()) - r0})`);
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  say(await onUnresolved(), "the end of the review shows the list");

  // Import's own work stays, also when Back comes from a track opened over it.
  await page.evaluate(() => { location.hash = "#/import"; });
  await sleep(500);
  await page.evaluate((id) => { location.hash = `#/library/edit/${id}`; }, one);
  say(await inEditor(one, "Song One"), "an address typed by hand opens its track");
  await page.goBack();
  await sleep(700);
  say((await at()) === "#/import" && !(await save.isVisible()), "Back from an unchanged track to Import shows Import's own page");

  // A track that is not there.
  await page.evaluate(() => { location.hash = "#/library/edit/99999"; });
  say(await until(() => page.getByText("Track not found").isVisible()), "an unknown track says so");
  await page.getByRole("button", { name: "Back to the library" }).click();
  say(await until(async () => (await at()) === "#/library"), "its button goes to the Library");

  // Old addresses leave no step of their own.
  await page.evaluate(() => { location.hash = "#/settings"; });
  await sleep(300);
  await page.evaluate(() => { location.hash = "#/library/browse"; });
  say(await until(async () => (await at()) === "#/library"), "the old Browse address moves on");
  await sleep(300);
  await page.goBack();
  say(await until(async () => (await at()) === "#/settings"), "and Back is not sent forward again");

  // Sheets on a phone.
  if (opts.viewport.width < 600) {
    await page.evaluate(() => { location.hash = "#/library/favorites"; });
    await onList();
    const before = await steps();
    await menu("Song Two");
    const sheet = page.getByRole("dialog");
    say(await until(() => sheet.isVisible()), "a track's menu opens as a sheet");
    await page.goBack();
    say(await until(async () => !(await sheet.isVisible())) && (await at()) === "#/library/favorites", "Back closes the sheet, the list stays");
    await menu("Song Two");
    await sleep(500);
    await page.getByRole("button", { name: "Add To", exact: true }).first().click();
    await sleep(900);
    say(await sheet.isVisible(), "Add to opens over it and stays open");
    await page.goBack();
    say(await until(async () => !(await sheet.isVisible())) && (await at()) === "#/library/favorites", "Back closes Add to, the list stays");
    say((await steps()) === before + 1, `no steps pile up (${(await steps()) - before})`);
    await page.getByText("Song Two", { exact: true }).first().click();
    const player = page.getByRole("button", { name: /open player/i }).first();
    await player.waitFor({ timeout: 8000 });
    await player.click();
    say(await until(() => sheet.isVisible()), "the player opens over the list");
    await sleep(600);
    await page.goBack();
    say(await until(async () => !(await sheet.isVisible())) && (await at()) === "#/library/favorites", "Back closes the player, the list stays");
    await page.goBack();
    say(await until(async () => (await at()) === "#/settings"), `one more Back leaves the list (${await at()})`);
  }
  await ctx.close();
}

try {
  for (const [i, t] of TITLES.entries()) {
    const f = path.join(os.tmpdir(), `ametone-guard-nav-${i}.mp3`);
    tone(f, 20, 300 + 100 * i);
    await be.upload({ id: `navvid${i}`, title: t, audio: f, original: f });
  }
  for (const x of await be.items()) await be.api("PATCH", `/library/${x.id}/favorite`, { favorite: true });
  const wait = new FormData();
  for (const [i, t] of ["Wait One", "Wait Two"].entries()) {
    const f = path.join(os.tmpdir(), `${t}.mp3`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=${700 + 100 * i}:duration=15`, "-metadata", `title=${t}`, "-metadata", "artist=Tester", f]);
    wait.append("files", new Blob([fs.readFileSync(f)]), path.basename(f));
  }
  wait.append("later", "true");
  const imported = await fetch(`${be.base}/library/import`, { method: "POST", body: wait });
  if (!imported.ok) throw new Error(`import: ${imported.status} ${await imported.text()}`);
  await run("computer", { viewport: { width: 1280, height: 900 } });
  await run("phone", { viewport: { width: 390, height: 844 }, hasTouch: true, ...(firefox ? {} : { isMobile: true }) });
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
}
finish(() => be.stop());
