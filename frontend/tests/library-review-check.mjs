// LIB-47, LIB-65, LIB-66, PLY-51, VIS-08: the track menu's groups and New Playlist, the menu at the pointer, the
// greyed controls, Minimize Player, the phone sheet, focus after closing. Usage: AMETONE_PYTHON=<python> node frontend/tests/library-review-check.mjs
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("library-review");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
for (const [i, name] of ["Alpha", "Bravo", "Charlie"].entries()) {
  const f = path.join(srv.dir, `${name}.mp3`);
  tone(f, 30 + i, 220 + i * 50);
  const form = new FormData();
  form.set("files", new Blob([fs.readFileSync(f)]), `${name}.mp3`);
  await fetch(`${srv.base}/library/import`, { method: "POST", body: form });
}
const items = await srv.items();
const named = Object.fromEntries(items.map((t) => [t.title, t]));
const pl = await srv.api("POST", "/playlists", { name: "Mix", kind: "manual" });
await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id: named.Alpha.track_id });
const share = await srv.api("POST", "/shares", { kind: "track", ref: named.Alpha.track_id, title: "Listen", duration: "7d" }).catch(() => null);

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const open = async (phone) => {
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1400, height: 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
  await p.goto(`${srv.base}/#/library`);
  await p.getByText("Bravo", { exact: true }).first().waitFor();
  return p;
};

// Computer
{
  const p = await open(false);
  await p.getByRole("button", { name: "More actions for Bravo" }).click();
  const menu = p.getByRole("menu").first();
  await menu.waitFor();
  const order = await menu.evaluate((m) => [...m.children].map((c) => (c.getAttribute("role") === "separator" ? "—" : c.textContent.trim())));
  const at = (t) => order.findIndex((x) => x.startsWith(t));
  check(order[at("Select") + 1] === "—" && order[at("Add to Queue") + 1] === "—" && order[at("Add To") + 1] === "—" && order[at("Save File") + 1] === "—", "the track menu is in groups", order.join(" | "));
  await p.getByRole("menuitem", { name: /Add To/ }).hover();
  await p.getByRole("menuitem", { name: "New Playlist" }).click();
  await p.getByRole("textbox", { name: "New playlist name" }).fill("Fresh");
  await p.getByRole("button", { name: "Create" }).click();
  await sleep(1200);
  const fresh = (await srv.api("GET", "/playlists")).items.find((x) => x.name === "Fresh");
  check(fresh && fresh.count === 1, "New Playlist in Add To makes it with the track in it", JSON.stringify(fresh));

  // Right-click: the menu at the pointer
  const row = p.getByText("Charlie", { exact: true }).first();
  const box = await row.boundingBox();
  await row.click({ button: "right", position: { x: 10, y: 5 } });
  const m2 = p.getByRole("menu").first();
  await m2.waitFor();
  const mb = await m2.boundingBox();
  check(Math.abs(mb.x - (box.x + 10)) < 40 && Math.abs(mb.y - (box.y + 5)) < 40, "right-click opens the menu at the pointer", JSON.stringify({ mb, box }));
  await p.keyboard.press("Escape");

  // Keys: Space plays, Shift+Right goes to the next track
  await p.locator("main [role=list] [data-row-main]").first().click();
  await sleep(1200);
  await p.locator("body").click({ position: { x: 700, y: 5 } });
  const title = () => p.locator('[aria-label="Now playing"]').first().innerText().catch(() => "");
  const was = (await title()).split("\n").find((l) => ["Alpha", "Bravo", "Charlie"].includes(l));
  await p.keyboard.press("Shift+ArrowRight");
  await sleep(1200);
  const now = (await title()).split("\n").find((l) => ["Alpha", "Bravo", "Charlie"].includes(l));
  check(was && now && now !== was, "Shift with the right arrow goes to the next track", `${was} -> ${now}`);
  const playing = () => p.getByRole("button", { name: /^Pause/ }).count();
  const before = await playing();
  await p.keyboard.press("Space");
  await sleep(700);
  check((await playing()) !== before, "Space plays or pauses");

  // The full player: its ⌄ only shrinks it
  await p.getByRole("button", { name: "Open player" }).first().click();
  check(await p.getByRole("button", { name: "Minimize Player" }).isVisible(), "the full player's ⌄ is Minimize Player");
  await p.getByRole("button", { name: "Minimize Player" }).click();
  await p.locator(".full-player").waitFor({ state: "detached" }); // it slides out

  // A playlist: the order button stays, greyed
  await p.goto(`${srv.base}/#/library/playlist/${pl.id}`);
  await p.locator("main").getByText("Playlist Order", { exact: true }).first().waitFor();
  const dir = p.getByRole("button", { name: "Playlist Order has no direction" });
  check((await dir.count()) === 1 && (await dir.isDisabled()), "in a playlist the order button is greyed, not gone");

  // Unresolved: the heart is greyed
  await srv.api("POST", "/library/set-aside", { ids: [named.Charlie.id] });
  await p.goto(`${srv.base}/#/library/unresolved`);
  await p.locator("main [role=list]").getByText("Charlie", { exact: true }).first().waitFor();
  const heart = p.getByRole("button", { name: "Tracks in Unresolved cannot be favorites" });
  check((await heart.count()) === 1 && (await heart.isDisabled()), "the heart is greyed in Unresolved");
  await srv.api("POST", "/library/resolve", { ids: [named.Charlie.id] });

  // A selection's Add To lists the Shared lists too; × puts the focus back on the list
  await p.goto(`${srv.base}/#/library`);
  await p.getByText("Bravo", { exact: true }).first().click({ modifiers: ["Control"] });
  const bar = p.locator('[role=toolbar][aria-label="Selected tracks"]');
  await bar.getByRole("button", { name: /Actions/ }).click();
  await p.getByRole("menuitem", { name: "Add To", exact: true }).click();
  await sleep(600);
  if (share) check(await p.getByRole("dialog").getByRole("button", { name: /Listen/ }).isVisible(), "a selection's Add To has the Shared lists");
  await p.keyboard.press("Escape");
  await sleep(400);
  await bar.getByRole("button", { name: "Clear Selection" }).click();
  await sleep(300);
  check(await p.evaluate(() => !!document.activeElement?.closest("main [role=list]")), "after the selection is cleared the focus is in the list");
  await p.context().close();
}

// Phone
{
  const p = await open(true);
  const dots = p.getByRole("button", { name: "More actions for Bravo" });
  await dots.click();
  const sheet = p.getByRole("dialog");
  await sheet.waitFor();
  const del = sheet.getByRole("button", { name: "Delete", exact: true });
  check(await del.evaluate((el) => el.className.includes("danger")), "the phone sheet's Delete is in the danger colour");
  check((await sheet.locator('[role="separator"], hr, [data-orientation="horizontal"]').count()) >= 2, "the phone sheet's list is in groups");
  const header = sheet.getByRole("heading").first().locator("xpath=ancestor::div[contains(@class, 'p-panel')][1]");
  check((await header.evaluate((el) => getComputedStyle(el).borderBottomWidth)) === "0px", "the sheet's header has no line under it");
  await p.keyboard.press("Escape");
  await sleep(600);
  check(await dots.evaluate((el) => el === document.activeElement), "closing the sheet puts the focus back on its ⋮");
  await p.getByRole("button", { name: /^Sort by/ }).click();
  await sleep(400);
  check(await p.evaluate(() => document.activeElement?.getAttribute("type") !== "search"), "on a phone the field picker opens without the keyboard");
  const list = p.locator("[data-radix-popper-content-wrapper]");
  const lb = await list.boundingBox();
  check(lb && lb.y + lb.height <= 844, "the picker's list fits the screen", JSON.stringify(lb));
  await p.context().close();
}

await browser.close();
finish(srv.stop);
