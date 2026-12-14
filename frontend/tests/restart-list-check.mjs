// PLY-48, PLY-49: the app closed and opened again as the same device has its whole list: order, place, Up Next, modes, name.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/restart-list-check.mjs
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("restart-list");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 240, 220);
for (const [i, t] of ["Echo", "Delta", "Charlie", "Bravo", "Alpha"].entries()) {
  await srv.upload({ id: `rl${i}`, title: t, audio: mp3 });
  await sleep(1100); // the newest is first: Alpha, Bravo, Charlie, Delta, Echo
}
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" });
// The apps keep their device id for good; a browser tab gets it from here.
await ctx.addInitScript(() => {
  sessionStorage.setItem("ametone.device.tab", "guard-device");
  localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
  const A = window.Audio;
  window.__els = [];
  window.Audio = function (...a) { const e = new A(...a); window.__els.push(e); return e; };
});
async function open() {
  const p = await ctx.newPage();
  await p.goto(`${srv.base}/#/library/all`);
  await p.locator("[data-np-panel]").waitFor();
  await p.getByText("Alpha", { exact: true }).first().waitFor();
  await sleep(2000);
  return p;
}
const panel = (p) => p.locator("[data-np-panel]");
const title = async (p) => (await panel(p).innerText()).split("\n").find((x) => /^(Alpha|Bravo|Charlie|Delta|Echo)$/.test(x));
const press = async (p, n) => { await panel(p).getByRole("button", { name: n, exact: true }).click(); await sleep(1200); };
const sounds = (p) => p.evaluate(() => window.__els.some((x) => !x.paused && x.currentTime > 0));
const room = () => srv.api("GET", "/playback/list");
const kept = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("ametone_resume.list")));
const menu = async (p, name, item) => {
  await p.getByText(name, { exact: true }).last().click({ button: "right" });
  await p.getByRole("menuitem", { name: item, exact: true }).click();
  await sleep(400);
};
const reopen = async (p) => { await sleep(4000); await p.close(); await sleep(1200); return open(); };

let p = await open();
await p.getByText("Alpha", { exact: true }).first().click();
await sleep(1500);
await press(p, "Next");
check((await title(p)) === "Bravo", "before: Next plays Bravo");
p = await reopen(p);
check((await title(p)) === "Bravo" && !(await sounds(p)), "opened again: Bravo, paused");
check((await room()).list.length === 5, "the server still has the whole list");
await press(p, "Play");
check(await sounds(p), "Play plays");
check((await room()).list.length === 5, "and leaves the server's list whole");
await press(p, "Next");
check((await title(p)) === "Charlie" && (await sounds(p)), "Next plays Charlie");
await press(p, "Pause");
check(!(await sounds(p)), "Pause pauses");
await press(p, "Previous");
check((await title(p)) === "Bravo", "Previous goes back to Bravo");
await press(p, "Previous");
check((await title(p)) === "Alpha", "and to Alpha, heard before the restart");

// Up Next, Shuffle and Repeat.
await menu(p, "Echo", "Add to Queue");
await press(p, "Shuffle");
const before = await kept(p);
p = await reopen(p);
const after = await kept(p) ;
check(JSON.stringify(after) === JSON.stringify(before) && after.queue.length === 1 && after.shuffle, "Up Next, Shuffle, the order and the list's name are the same");
await press(p, "Next");
check((await title(p)) === "Echo", "Next plays the queued track");

// The list was kept nowhere on the device (an older version): the server's is taken, not replaced.
await sleep(4000);
await p.evaluate(() => localStorage.removeItem("ametone_resume.list"));
await p.close();
await sleep(1000);
p = await open();
await sleep(2500);
check((await room()).list.length === 5 && (await kept(p))?.list.length === 5, "nothing kept here: the server's list comes back");

// A queued track from outside the list: the list goes on from its place, also after a restart.
const ids = (await srv.items()).filter((t) => ["Alpha", "Bravo", "Charlie", "Delta"].includes(t.title)).sort((x, y) => x.title.localeCompare(y.title)).map((t) => t.track_id);
const pl = await srv.api("POST", "/playlists", { name: "Four" });
for (const track_id of ids) await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id });
const go = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await sleep(1500); };
await p.reload();
await sleep(2000);
await go(`#/library/playlist/${pl.id}`);
await p.locator("main").getByText("Charlie", { exact: true }).first().click();
await sleep(1500);
await go("#/library/all");
await menu(p, "Echo", "Add to Queue");
await press(p, "Shuffle"); // off again
await press(p, "Next");
check((await title(p)) === "Echo", "a queued track from outside the list plays");
p = await reopen(p);
await press(p, "Next");
check((await title(p)) === "Delta", "then the list goes on from its place");

// A queued track that is in the list too: back to the list's own place, also backwards and after a restart.
await go("#/library/all");
await p.locator("main").getByText("Alpha", { exact: true }).first().click();
await sleep(1500);
await menu(p, "Delta", "Add to Queue");
await press(p, "Next");
check((await title(p)) === "Delta", "a queued track from the same list plays");
p = await reopen(p);
await press(p, "Next");
check((await title(p)) === "Bravo", "then the list goes on from where it was");
await press(p, "Previous");
check((await title(p)) === "Delta", "Previous goes back to the queued track");
await press(p, "Next");
check((await title(p)) === "Bravo", "and Next from there to the list again");
await press(p, "Previous");
await press(p, "Previous");
check((await title(p)) === "Alpha", "Previous twice reaches the track before the queue");
await press(p, "Next");
check((await title(p)) === "Bravo", "and the list goes on after it");

// Closed for good: nothing comes back.
await panel(p).getByRole("button", { name: "Close player" }).click({ force: true });
await sleep(1000);
await p.close();
p = await open();
check(!(await title(p)), "a closed player stays closed");

// Without the server: the kept list is enough.
await p.getByText("Alpha", { exact: true }).first().click();
await sleep(5000);
await p.close();
await srv.down();
await srv.back(); // the restarted server knows no list
p = await open();
await press(p, "Next");
check((await title(p)) === "Bravo" && (await sounds(p)), "after a server restart too: Next plays Bravo");
await sleep(1000);
check((await room()).list.length === 5, "and the server has the list again");
await browser.close();
finish(srv.stop);
