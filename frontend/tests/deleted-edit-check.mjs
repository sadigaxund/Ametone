// NAV-6: a track moved to the Trash leaves the editor without a question: its menu, a selection, another device.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/deleted-edit-check.mjs
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("deleted-edit");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 30, 220);
for (const t of ["Echo", "Delta", "Charlie", "Bravo", "Alpha"]) await srv.upload({ id: `d${t}`, title: t, audio: mp3, original: mp3 });
const ids = Object.fromEntries((await srv.items()).map((t) => [t.title, t.id]));
const browser = await chromium.launch({ args: ["--mute-audio"] });
const ctx = await newContext(browser, { viewport: { width: 1400, height: 1000 }, serviceWorkers: "block" });
const p = await ctx.newPage();
const go = (hash) => p.evaluate((h) => { location.hash = h; }, hash);
const title = p.getByRole("textbox", { name: "Title", exact: true });
const asked = () => p.getByText("Discard your changes?").isVisible();
const typed = async (t) => {
  await go(`#/library/edit/${ids[t]}`);
  await title.waitFor();
  await p.getByRole("button", { name: "Save", exact: true }).waitFor();
  await sleep(2500);
  await title.fill(`${t} typed`);
};
const list = async () => { await go("#/library/all"); await p.getByText("Alpha", { exact: true }).first().waitFor(); await sleep(800); };
const opens = async (t, how) => {
  await go(`#/library/edit/${ids[t]}`);
  await sleep(2500);
  check(!(await asked()) && (await title.inputValue()) === t, `${how}: ${t} opens without a question`);
};
const toTrash = async (t) => {
  await p.getByRole("button", { name: `More actions for ${t}` }).click();
  await p.getByRole("menuitem", { name: "Delete" }).click();
  await p.getByRole("button", { name: "Move to Trash" }).click();
  await sleep(1200);
};

await p.goto(`${srv.base}/#/library/all`);
await p.getByText("Alpha", { exact: true }).first().waitFor();
await sleep(1000);
await typed("Echo");
await list();
await toTrash("Echo");
await opens("Alpha", "deleted from its menu");

// Another track deleted: the question stays for the one that is open.
await typed("Alpha");
await list();
await toTrash("Delta");
await go(`#/library/edit/${ids.Charlie}`);
await p.getByText("Discard your changes?").waitFor({ timeout: 5000 }).catch(() => {});
check(await asked(), "another track deleted: the open one is still asked about");
await p.getByRole("button", { name: "Discard Changes" }).click();
await sleep(2500);

// On another device.
await title.fill("Charlie typed");
await srv.api("DELETE", `/library/${ids.Charlie}`);
await list();
await sleep(1500);
await opens("Bravo", "deleted on another device");

// The same, with the list loaded again meanwhile and the Import tab pressed.
await title.fill("Bravo typed");
await srv.upload({ id: "dFoxtrot", title: "Foxtrot", audio: mp3, original: mp3 });
ids.Foxtrot = (await srv.items()).find((t) => t.title === "Foxtrot").id;
await srv.api("DELETE", `/library/${ids.Bravo}`);
await p.evaluate(() => window.dispatchEvent(new Event("ametone:server-back")));
await sleep(2500);
check(await p.getByText("Track not found").isVisible(), "its page says the track is gone when the list loads again");

// A refused delete keeps the edit.
await typed("Foxtrot");
await list();
await p.route(/\/library\/\d+$/, (r) => (r.request().method() === "DELETE" ? r.fulfill({ status: 500, body: "{}" }) : r.continue()));
await toTrash("Foxtrot");
await go(`#/library/edit/${ids.Foxtrot}`);
await sleep(1500);
check((await title.inputValue()) === "Foxtrot typed", "a refused delete keeps what was typed");
await browser.close();
finish(srv.stop);
