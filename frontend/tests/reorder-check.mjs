// LIB-12, SET-13: in every list that can be reordered the rows move aside for the dragged one, which is raised; on
// release nothing jumps back; an open proxy editor closes when a drag starts.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/reorder-check.mjs
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("reorder");
const far = await startBackend("reorder-remote", { SAVE_DIRECTORY: undefined, REMOTE_URLS: undefined });
const stop = async () => { await far.stop(); await srv.stop(); };
process.on("uncaughtException", async (e) => { console.error(e); await stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 5, 220);
const names = Array.from({ length: 60 }, (_, i) => `Song ${String(i).padStart(2, "0")}`);
await Promise.all(names.map((t, i) => srv.upload({ id: `ro${i}`, title: t, artist: `Artist ${i % 4}`, audio: mp3 })));
for (const n of ["One", "Two", "Three", "Four"]) await srv.api("POST", "/playlists", { name: n });
const pl = Object.values(await srv.api("GET", "/playlists")).flat()[0];
const tracks = (await srv.items()).sort((a, b) => a.title.localeCompare(b.title));
for (const t of tracks) await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id: t.track_id });
await srv.api("PUT", "/pins", { items: [0, 1, 2].map((i) => ({ field: "artist", value: `Artist ${i}` })) });
const port = new URL(srv.base).port;
await far.api("PUT", "/remote/servers", { servers: [`http://127.0.0.1:${port}`, `http://localhost:${port}`, `http://127.0.0.2:${port}`].map((url) => ({ url, headers: [] })) });

const browser = await chromium.launch({ args: ["--mute-audio"] });
const ctx = await newContext(browser, { viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
const p = await ctx.newPage();

/** Drag a row of a list two places down and report what happened on the way and after the drop. */
async function drag(page, label, name, from = 0) {
  const ul = page.locator(`ul[aria-label="${label}"]`);
  await ul.waitFor();
  await ul.evaluate((u) => u.getBoundingClientRect().height < innerHeight / 2 && u.scrollIntoView({ block: "center" }));
  await sleep(200);
  const rows = ul.locator(":scope > li"), text = async () => (await rows.allInnerTexts()).map((t) => t.split("\n").find((x) => x.trim()));
  const before = await text();
  const row = await ul.locator(":scope > li").nth(from).boundingBox(), third = await rows.nth(from + 2).boundingBox();
  const handle = rows.nth(from).locator('[aria-roledescription="sortable handle"]:not(.sr-only)'), h = (await handle.count()) ? await handle.boundingBox() : { x: row.x + 60, y: row.y, width: 4, height: row.height };
  const x = h.x + h.width / 2, y = h.y + h.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 12, { steps: 3 });
  await page.mouse.move(x, y + third.y - row.y + 2, { steps: 8 });
  await sleep(750); // the rows have settled
  const mid = await ul.evaluate((u, i) => { const li = [...u.children]; return { aside: [i + 1, i + 2].map((k) => new DOMMatrix(getComputedStyle(li[k]).transform).m42), raised: getComputedStyle(li[i].firstElementChild).boxShadow !== "none", line: !!u.querySelector("[data-drop]") && getComputedStyle(u.querySelector("[data-drop]"), "::after").content !== "none" }; }, from);
  // Every frame after the release: the place of the row that was first must never be taken by another than the next one.
  await ul.evaluate((u, i) => { window.__seen = new Set(); const t0 = performance.now(), look = () => { const r = [...u.children].map((l) => [l.getBoundingClientRect().top, l.innerText.split("\n").find((x) => x.trim())]).sort((a, b) => a[0] - b[0]); if (!u.querySelector("[data-dragging]")) window.__seen.add(r[i][1]); if (performance.now() - t0 < 900) requestAnimationFrame(look); }; requestAnimationFrame(look); }, from);
  await page.mouse.up();
  await sleep(1000);
  const seen = await page.evaluate(() => [...window.__seen]), after = await text();
  const want = [...before];
  want.splice(from + 2, 0, want.splice(from, 1)[0]);
  const pitch = third.y - row.y;
  check(mid.aside.every((d) => Math.abs(d + pitch / 2) < 3) && mid.raised && !mid.line, `${name}: the rows move aside (${mid.aside.map(Math.round)} of ${Math.round(pitch / 2)} px), the dragged one is raised, no line`);
  check(JSON.stringify(after) === JSON.stringify(want), `${name}: the row is where it was dropped`);
  check(seen.length === 1 && seen[0] === want[from], `${name}: no flash of the old order on release (${seen})`);
}

await p.goto(`${srv.base}/#/library/playlist/${pl.id}`);
await sleep(1500);
await drag(p, "Playlists", "Playlists");
await drag(p, "Pinned Groups", "Pinned");
await p.getByRole("button", { name: `Edit ${pl.name}` }).click(); // its handles show after Reorder (LIB-70)
await p.getByRole("menuitem", { name: "Reorder" }).click();
await drag(p, `Tracks in ${pl.name}`, "a playlist's tracks", 1);

// A long list keeps up with the pointer.
const slow = await p.evaluate(async () => {
  const h = document.querySelectorAll('ul[aria-label^="Tracks in"] [aria-roledescription="sortable handle"]')[4] ;
  const r = h.getBoundingClientRect(), ev = (t, y) => h.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, button: 0, clientX: r.x + 5, clientY: y, isPrimary: true }));
  h.setPointerCapture = () => {}; h.releasePointerCapture = () => {};
  ev("pointerdown", r.y); const ms = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(), drawn = new Promise((f) => new MutationObserver((_, o) => { o.disconnect(); f(); }).observe(h.closest("ul"), { subtree: true, attributes: true })); ev("pointermove", r.y + (i + 1) * 6); await drawn; ms.push(performance.now() - t); await new Promise((f) => requestAnimationFrame(f)); }
  ev("pointercancel", r.y); ms.sort((a, b) => a - b); return ms[15];
});
check(slow < 16, `60 tracks: one move of the pointer takes ${slow.toFixed(1)} ms`);

const q = await ctx.newPage();
await q.goto(`${far.base}/#/settings`);
await q.getByText("Proxies", { exact: true }).waitFor();
await sleep(1500);
check((await q.getByText("Other ways to the same server").count()) === 0 && (await q.getByRole("button", { name: "Check Now", exact: true }).innerText()) === "", "the Proxies heading: the explanation in the (i), Check Now as its icon");
await drag(q, "Proxies", "Proxies");
check((await q.evaluate(() => fetch("/remote/servers").then((x) => x.json()))).servers.at(-1).url.includes("127.0.0.1"), "the new order is stored");
await q.locator('ul[aria-label="Proxies"] > li').first().getByRole("button").last().click();
await sleep(300);
const editing = await q.getByRole("button", { name: "Save & Test" }).count();
const hb = await q.locator('ul[aria-label="Proxies"] [aria-roledescription="sortable handle"]').last().boundingBox();
await q.mouse.move(hb.x + 8, hb.y + 8);
await q.mouse.down();
await q.mouse.move(hb.x + 8, hb.y + 4);
await sleep(250);
const now = await q.locator('ul[aria-label="Proxies"] [data-dragging] [aria-roledescription="sortable handle"]').boundingBox();
check(editing === 1 && (await q.getByRole("button", { name: "Save & Test" }).count()) === 0, "an open proxy editor closes when a drag starts");
console.log(`the dragged row is ${Math.round(now.y - hb.y)} px from where it was taken`);
await q.mouse.up();
await browser.close();
finish(stop);
