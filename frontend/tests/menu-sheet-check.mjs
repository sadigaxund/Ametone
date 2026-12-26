// LIB-73 and LIB-74: every menu on a phone is one sheet (red button on top, boxes, big buttons at the thumb), computers keep
// lists; groups stay in Browse without tracks, are made, get a picture and go only while empty. What deletes asks first.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/menu-sheet-check.mjs   (a fresh `npm run build`)
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("menu-sheet");
const mp3 = path.join(srv.dir, "a.mp3"), png = path.join(srv.dir, "p.png");
tone(mp3, 30);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=red:s=64x64", "-frames:v", "1", png]);
for (let i = 0; i < 3; i++) await srv.upload({ id: `ms${i}`, title: `Song ${i}`, artist: "Iris Malo", audio: mp3 });
const items = await srv.items();
for (const it of items) await srv.api("PATCH", `/library/${it.id}`, { genres: ["Rock"] });
await srv.api("POST", "/playlists", { name: "Late Night", kind: "manual" });
const pl = (await (await fetch(`${srv.base}/playlists`)).json()).items[0];
for (const it of items) await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id: it.track_id });
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const until = async (f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await f().catch(() => false)) return true; return false; };

async function run(phone) {
  const tag = phone ? "phone" : "computer";
  const ctx = await newContext(browser, phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" } : { viewport: { width: 1280, height: 850 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")); });
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(String(e)));
  const sheet = p.getByRole("dialog"), menu = p.getByRole("menu"), ask = p.getByRole("dialog").or(p.getByRole("alertdialog")).filter({ hasText: "from Browse?" });
  const shut = async () => { await p.keyboard.press("Escape"); await until(async () => (await sheet.count()) + (await menu.count()) + (await ask.count()) === 0); await sleep(250); };
  /** The sheet's red button, boxes from the top and big buttons, by their place. */
  const read = async () => {
    await sheet.waitFor();
    await sleep(500);
    return sheet.evaluate((d) => {
      const all = [...d.querySelectorAll("button")].map((b) => ({ t: b.getAttribute("aria-label") || b.innerText.trim(), off: b.disabled, r: b.getBoundingClientRect(), box: !!b.closest(".grid.grid-cols-2") })).filter((b) => b.t);
      const big = all.filter((b) => !b.box).slice(1);
      return { red: all[0].t, redOff: all[0].off, redRight: innerWidth - all[0].r.right, boxes: all.filter((b) => b.box).map((b) => b.t), big: big.map((b) => b.t), off: all.filter((b) => b.off).map((b) => b.t),
        inside: all.every((b) => b.r.left >= 0 && b.r.right <= innerWidth && b.r.height >= 40), bigLowest: big.every((b) => all.filter((x) => x.box).every((x) => x.r.bottom <= b.r.top)),
        cut: [...d.querySelectorAll(".grid.grid-cols-2 button")].filter((b) => b.scrollWidth > b.clientWidth + 1).length };
    });
  };
  const list = async () => { await menu.waitFor(); return (await menu.getByRole("menuitem").allInnerTexts()).map((t) => t.trim()); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await p.goto(`${srv.base}/#/library/all`);
  await p.getByRole("button", { name: "More actions for Song 0" }).click();
  if (phone) {
    const s = await read();
    check(s.red === "Delete" && s.redRight < 24 && same(s.big, ["Play Next", "Add to Queue", "Favorite", "Add To"]) && s.bigLowest && s.inside && !s.cut, `${tag}: a song: red button at the right, the four big ones lowest (${s.big})`);
    check(s.boxes[0] === "Move to Unresolved" && s.boxes.at(-1) === "Select", `${tag}: the rarest first, Select last (${s.boxes})`);
    await sheet.getByRole("button", { name: "Select" }).click();
    await p.getByRole("button", { name: "Actions", exact: true }).click();
    const a = await read();
    check(a.red === "Move to Trash" && same(a.big, ["Play Next", "Add to Queue", "Favorite", "Add To"]) && a.boxes.at(-1) === "Select All", `${tag}: the selection has the same sheet (${a.boxes})`);
    await sheet.getByRole("button", { name: "Select All" }).click();
    await p.getByText("3 Selected").waitFor();
    await p.getByRole("button", { name: "Actions", exact: true }).click();
    check((await read()).off.includes("Select All"), `${tag}: Select All stays, greyed, once all are picked`);
    await shut();
    await p.getByRole("button", { name: "Clear Selection" }).click();
  } else {
    const l = await list();
    check((await sheet.count()) === 0 && l[0] === "Select" && same(l.slice(-5), ["Share", "Edit", "Search Details", "More", "Delete"]), `${tag}: a song keeps its list`);
    await shut();
  }

  // A playlist, from the sidebar.
  if (phone) await p.getByRole("button", { name: "Browse", exact: true }).first().click();
  await p.getByRole("button", { name: "Actions for playlist Late Night" }).click();
  if (phone) {
    const s = await read();
    check(s.red === "Delete Playlist" && same(s.big, ["Play", "Shuffle", "Keep Offline", "Add Tracks"]) && same(s.boxes, ["Reorder", "Share", "Edit"]), `${tag}: a playlist (${s.big}; ${s.boxes})`);
    await sheet.getByRole("button", { name: "Reorder" }).click();
    check(await until(() => p.getByText("Drag tracks into the order you like.").isVisible()), `${tag}: Reorder opens it with its handles`);
    await p.getByRole("button", { name: "Done" }).click();
    await p.getByRole("button", { name: "Edit Late Night" }).click();
    check((await read()).red === "Delete Playlist", `${tag}: its page's pencil opens the same sheet`);
    await sheet.getByRole("button", { name: "Add Tracks" }).click();
    check(await until(() => p.getByText("Add Tracks to “Late Night”").isVisible()), `${tag}: Add Tracks`);
    await shut();
  } else {
    check(same(await list(), ["Edit Playlist", "Keep Offline", "Delete Playlist"]), `${tag}: a playlist keeps its list`);
    await shut();
  }

  // Groups.
  const name = phone ? "Tango" : "Samba";
  await p.goto(`${srv.base}/#/library/browse/genre`);
  await p.locator('[data-flip="Rock"]').waitFor();
  const tiles = () => p.evaluate(() => [...document.querySelectorAll("[data-flip]")].map((e) => e.dataset.flip));
  await p.getByRole("button", { name: "New Genre" }).click();
  await p.getByLabel("Name").fill("rock");
  check(await p.getByText("Rock is already in Browse.").isVisible() && await p.getByRole("button", { name: "Create" }).isDisabled(), `${tag}: a genre that is there is not made twice`);
  await p.getByLabel("Name").fill(name);
  await p.getByLabel("Cover image file").setInputFiles(png);
  await sleep(300);
  await p.getByRole("button", { name: "Create" }).click();
  const tile = p.locator(`[data-flip="${name}"]`);
  await tile.waitFor();
  check((await tiles()).indexOf(name) === (await tiles()).length - 2 && (await tile.innerText()).includes("0"), `${tag}: the new one comes last, before New Genre (${await tiles()})`);
  check(await until(() => tile.locator("img").evaluate((i) => i.complete && i.naturalWidth > 0)), `${tag}: with its picture`);
  await p.reload();
  await p.getByText("Genres", { exact: true }).click();
  await tile.waitFor();
  await p.locator('[data-flip="Rock"]').click({ button: "right" });
  if (phone) { const s = await read(); check(s.red === "Remove from Browse" && s.redOff && same(s.big, ["Play", "Shuffle", "Keep Offline", "Pin"]), `${tag}: a genre with tracks cannot go: the bin is greyed`); }
  else check(await menu.getByRole("menuitem", { name: "Remove from Browse" }).getAttribute("aria-disabled") === "true", `${tag}: a genre with tracks cannot go: greyed`);
  await shut();
  await tile.click();
  check(await until(() => p.getByText("No tracks yet").isVisible()), `${tag}: its page says it has no tracks yet`);
  await p.goBack();
  await tile.waitFor();
  await tile.click({ button: "right" });
  const remove = phone ? sheet.getByRole("button", { name: "Remove from Browse" }) : menu.getByRole("menuitem", { name: "Remove from Browse" });
  await remove.click();
  await ask.getByRole("button", { name: "Remove" }).click();
  check(await until(async () => !(await tiles()).includes(name)), `${tag}: it goes after a question`);
  check(await until(async () => !(await (await fetch(`${srv.base}/facets`)).json()).genre.includes(name)), `${tag}: and its picture with it`);

  // Change Image: a removal waits for Save.
  await sleep(600);
  await p.locator('[data-flip="Rock"]').click({ button: "right" });
  await p.getByRole(phone ? "button" : "menuitem", { name: "Change Image" }).click();
  await p.getByLabel("Cover image file").setInputFiles(png);
  await p.getByRole("button", { name: "Save" }).click();
  const listed = async () => (await (await fetch(`${srv.base}/facets`)).json()).genre.includes("Rock");
  check(await until(listed), `${tag}: Change Image sets it`);
  await until(async () => (await sheet.count()) === 0);
  await sleep(600);
  await p.locator('[data-flip="Rock"]').click({ button: "right" });
  await p.getByRole(phone ? "button" : "menuitem", { name: "Change Image" }).click();
  await p.getByRole("button", { name: "Remove Image" }).click();
  check(await listed(), `${tag}: Remove changes nothing yet`);
  await p.getByRole("button", { name: "Save" }).click();
  check(await until(async () => !(await listed())), `${tag}: Save removes it`);
  check(!errors.length, `${tag}: no page errors ${errors[0] ?? ""}`);
  await ctx.close();
}
/** A phone whose step back comes late: a closed sheet's step never closes the sheet opened after it (NAV-5). */
async function late() {
  const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    localStorage.setItem("ametone.shared", "off");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const back = history.back.bind(history);
    history.back = () => setTimeout(back, 350);
  });
  const p = await ctx.newPage(), sheet = p.getByRole("dialog"), steps = () => p.evaluate(() => history.length);
  p.setDefaultTimeout(7000);
  await p.goto(`${srv.base}/#/library/browse/genre`);
  await p.goto(`${srv.base}/#/library/all`);
  for (let i = 1; i <= 3; i++) {
    await p.getByRole("button", { name: "More actions for Song 1" }).click();
    await sheet.getByRole("button", { name: "Add To", exact: true }).click();
    await sleep(1100);
    check(await sheet.filter({ hasText: "Playlists" }).count() === 1, `a late step back: Add To stays open (${i})`);
    await p.goBack();
    check(await until(async () => (await sheet.count()) === 0) && (await p.evaluate(() => location.hash)) === "#/library/all", `a late step back: Back closes only the sheet (${i})`);
    await sleep(500);
  }
  for (let i = 0; i < 24; i++) await srv.api("POST", "/playlists", { name: `Many ${i}`, kind: "manual" });
  await p.reload();
  await p.getByRole("button", { name: "More actions for Song 1" }).click();
  await sheet.getByRole("button", { name: "Add To", exact: true }).click();
  await sheet.getByText("Many 0", { exact: true }).waitFor();
  await sleep(500);
  const rows = await sheet.evaluate((d) => [...d.querySelectorAll("button")].filter((b) => b.innerText.includes("Many")).map((b) => b.getBoundingClientRect().height));
  check(rows.length === 24 && Math.min(...rows) >= 40, `Add To with many playlists scrolls, its rows keep their height (${Math.min(...rows)} px)`);
  await p.goBack();
  await until(async () => (await sheet.count()) === 0);
  await sleep(500);
  const n = await steps();
  await p.getByRole("button", { name: "More actions for Song 1" }).click();
  await sheet.getByRole("button", { name: "Favorite", exact: true }).click();
  await sleep(700);
  check((await steps()) === n && (await p.evaluate(() => !history.state?.ametoneOverlay)), "a late step back: no empty step is left");
  await p.goBack();
  check(await until(async () => (await p.evaluate(() => location.hash)) === "#/library"), "a late step back: the next Back leaves the page");
  await ctx.close();
}
for (const phone of [true, false]) await run(phone).catch((e) => check(false, `${phone ? "phone" : "computer"}: ${String(e).slice(0, 400)}`));
await late().catch((e) => check(false, `late: ${String(e).slice(0, 400)}`));
finish(async () => { await browser.close(); await srv.stop(); });
