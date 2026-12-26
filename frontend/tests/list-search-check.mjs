// LIB-68 to LIB-70: each list keeps its own search and filters; the search field shows how many match, left of its ×, and
// the header keeps the whole list's numbers; a playlist's drag handles show only after Reorder. Phone and computer.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/list-search-check.mjs [folder for pictures]
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("listsearch");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 5);
await Promise.all(["Glass", "River", "Stone", "Glade", "Birch", "Cloud"].map((title, i) => srv.upload({ id: `ls${i}`, title, artist: `Artist ${i % 2}`, audio: mp3 })));
const make = async (name, n) => {
  const pl = await srv.api("POST", "/playlists", { name });
  for (const t of (await srv.items()).sort((a, b) => a.title.localeCompare(b.title)).slice(0, n)) await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id: t.track_id });
  return pl.id;
};
const one = await make("One", 5), two = await make("Two", 4);
const browser = await chromium.launch({ args: ["--mute-audio"] });
const size = { phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, computer: { viewport: { width: 1280, height: 900 } } };

await Promise.all(Object.entries(size).map(async ([where, opts]) => {
  const p = await (await newContext(browser, { ...opts, serviceWorkers: "block" })).newPage();
  p.setDefaultTimeout(10000);
  const go = async (to) => { await p.evaluate((h) => { location.hash = h; }, to); await sleep(700); };
  const field = p.locator('#app-main input[type="search"]'), handles = p.locator('ul[aria-label^="Tracks in"] [aria-roledescription="sortable handle"]:not(.sr-only)');
  const count = () => p.locator("[data-search-count]").getAttribute("data-search-count", { timeout: 1500 }).catch(() => null);
  const card = (l) => p.evaluate((n) => [...document.querySelectorAll("header[data-pane=header] span")].find((x) => x.textContent === n)?.nextElementSibling?.textContent, l);
  const rows = () => p.locator("#app-main [data-pick-index]").count();
  const shot = (n) => process.argv[2] && p.screenshot({ path: path.join(process.argv[2], `${where}-${n}.png`) });
  await p.goto(`${srv.base}/#/library/playlist/${one}`);
  await field.waitFor();
  await sleep(800);
  check((await count()) === null, `${where}: no count without a search`);
  await field.fill("gla");
  await sleep(300);
  check((await count()) === "2 of 5" && (await rows()) === 2, `${where}: the field shows ${await count()} (want 2 of 5)`);
  check((await card("Tracks")) === "5", `${where}: the header keeps the whole list's number (${await card("Tracks")})`);
  await shot("search");
  const box = await field.boundingBox(), text = await p.locator("[data-count]").boundingBox();
  check(text.x + text.width < box.x + box.width - 30, `${where}: the count ends ${Math.round(box.x + box.width - text.x - text.width)} px before the field's edge, clear of the ×`);

  await go(`#/library/playlist/${two}`);
  check((await field.inputValue()) === "" && (await rows()) === 4, `${where}: another playlist is not searched`);
  await go("#/library");
  check((await field.inputValue()) === "", `${where}: Browse is not searched`);
  await field.fill("r");
  await sleep(300);
  check(/^\d of 6$/.test((await count()) ?? ""), `${where}: Browse shows the count too (${await count()})`);
  await go(`#/library/playlist/${one}`);
  check((await field.inputValue()) === "gla", `${where}: back in the first playlist its search is still there`);

  const menu = async () => { await p.getByRole("button", { name: "Edit One" }).click(); return p.getByRole("menuitem", { name: "Reorder" }).or(p.getByRole("dialog").getByRole("button", { name: "Reorder" })); };
  check(await (await menu()).evaluate((e) => e.disabled || e.getAttribute("aria-disabled") === "true"), `${where}: Reorder is greyed while searched`);
  await p.keyboard.press("Escape");
  await sleep(300);
  await p.mouse.click(box.x + box.width - 18, box.y + box.height / 2); // the ×, where it is without a count
  await sleep(300);
  check((await field.inputValue()) === "" && (await rows()) === 5, `${where}: the × is at the field's right end and clears`);
  check((await handles.count()) === 0, `${where}: no drag handles`);
  await (await menu()).click();
  await sleep(500);
  const hearts = () => p.locator('ul[aria-label^="Tracks in"] button[aria-label^="Favorite"]').count();
  check((await handles.count()) === 5 && (await hearts()) === 0 && (await field.count()) === 0, `${where}: Reorder shows the handles, without hearts, menus and toolbar`);
  await shot("reorder");
  const titles = async () => (await p.locator('ul[aria-label^="Tracks in"] > li').allInnerTexts()).map((t) => t.split("\n")[0]);
  const before = await titles(), a = await handles.nth(0).boundingBox(), c = await handles.nth(2).boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  await p.mouse.move(a.x + a.width / 2, c.y + c.height / 2 + 2, { steps: 10 });
  await sleep(200);
  await p.mouse.up();
  await sleep(700);
  const after = await titles();
  check(after[2] === before[0] && after[0] === before[1], `${where}: a drag moves the track (${after.join(", ")})`);
  await p.getByRole("button", { name: "Done", exact: true }).click();
  await sleep(300);
  const list = await p.locator("#app-main [data-pick-index]").allInnerTexts();
  check((await handles.count()) === 0 && list[2]?.startsWith(before[0]) && (await field.count()) === 1, `${where}: Done brings the toolbar back, the order stays`);
}));
await browser.close();
finish(srv.stop);
