// PLY-12, PLY-53, LIB-67: the computer's full player slides open and closed and is dragged closed, its picture shows
// without the server (a small one at once, the kept one over it), and each list keeps its own sort order.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/full-player-check.mjs   (ffmpeg, a fresh `npm run build`)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const SHOTS = process.env.SHOTS;
const srv = await startBackend("full-player");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
for (const [i, name] of ["Alpha", "Bravo", "Charlie"].entries()) {
  const f = path.join(srv.dir, `${name}.mp3`);
  const jpg = path.join(srv.dir, `${name}.jpg`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `testsrc2=s=800x800:d=1:r=1,hue=h=${i * 120}`, "-frames:v", "1", jpg]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=${300 + i * 50}:duration=60`, "-i", jpg,
    "-map", "0:a", "-map", "1:v", "-c:v", "copy", "-disposition:v", "attached_pic", "-id3v2_version", "3", "-metadata", `title=${name}`, f]);
  const form = new FormData();
  form.set("files", new Blob([fs.readFileSync(f)]), `${name}.mp3`);
  await fetch(`${srv.base}/library/import`, { method: "POST", body: form });
}
const named = Object.fromEntries((await srv.items()).map((t) => [t.title, t]));
const pl = await srv.api("POST", "/playlists", { name: "Mix", kind: "manual" });
for (const n of ["Bravo", "Charlie", "Alpha"]) await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id: named[n].track_id });

const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const until = async (fn, ms = 10000) => { for (let t = 0; t < ms; t += 100) { if (await fn()) return true; await sleep(100); } return false; };
const order = () => p.locator("[data-row-main]").evaluateAll((r) => r.map((x) => /Alpha|Bravo|Charlie/.exec(x.textContent)?.[0]).filter(Boolean).join(" "));
const sortBy = async (name) => {
  await p.getByRole("button", { name: /^Sort by/ }).click();
  await p.getByRole("option", { name, exact: true }).or(p.getByRole("button", { name, exact: true })).first().click();
};

// Sort: each list its own, kept over a reload
await p.goto(`${srv.base}/#/library`);
await p.getByText("Bravo", { exact: true }).first().waitFor();
await sortBy("Title");
await p.getByRole("button", { name: /^Order:/ }).click();
check(await until(async () => (await order()) === "Alpha Bravo Charlie"), "Browse is sorted by Title, A to Z");
await p.goto(`${srv.base}/#/library/playlist/${pl.id}`);
check(await until(async () => (await order()) === "Bravo Charlie Alpha"), "a playlist keeps its own order");
await sortBy("Title");
check(await until(async () => (await order()) === "Charlie Bravo Alpha"), "and takes a sort of its own", await order());
await p.goto(`${srv.base}/#/library`);
await p.reload();
check(await until(async () => (await order()) === "Alpha Bravo Charlie"), "Browse has its sort back after a reload");
await p.goto(`${srv.base}/#/library/playlist/${pl.id}`);
check(await until(async () => (await order()) === "Charlie Bravo Alpha"), "and so has the playlist");
await p.goto(`${srv.base}/#/library/favorites`);
check(await p.getByRole("button", { name: "Sort by Last Changed" }).waitFor({ timeout: 5000 }).then(() => true, () => false), "a list never sorted has the default");

// The full player: slides in, covers the page, slides out
await p.goto(`${srv.base}/#/library`);
await p.getByText("Bravo", { exact: true }).first().click();
const openIt = async () => {
  await p.getByRole("button", { name: "Open Player" }).first().click({ force: true });
  await p.locator(".full-player").waitFor();
};
await openIt();
const top = () => p.locator(".full-player").evaluate((e) => Math.round(e.getBoundingClientRect().top)).catch(() => null);
check(await until(async () => (await top()) === 0, 3000), "the full player slides up to the top");
check(await p.locator(".full-player").evaluate((e) => { const r = e.getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight; }), "and covers the whole window");
if (SHOTS) { await sleep(700); await p.screenshot({ path: path.join(SHOTS, "full.png") }); }
// PLY-66: the layout at window sizes from a TV's to a large screen's
const was = p.viewportSize();
for (const [width, height] of [[960, 540], [1024, 600], [1440, 900], [2560, 1300]]) {
  await p.setViewportSize({ width, height });
  await sleep(300);
  const g = await p.evaluate(() => {
    const f = document.querySelector(".full-player .player-frame"), r = (q) => f.querySelector(q).getBoundingClientRect(), c = r(".player-cover > *"), low = r(".player-low"), sides = [...f.querySelectorAll(".player-side")].map((e) => e.getBoundingClientRect()), row = r(".player-row"), line = r(".player-line"), q = r(".full-player-queue");
    return { above: c.bottom <= low.top, square: Math.abs(c.width - c.height) < 1.5, middle: Math.abs((c.x + c.right) / 2 - innerWidth / 2) < 1, corners: sides[0].x < 40 && innerWidth - sides[1].right < 40, oneRow: Math.abs((sides[0].y + sides[0].bottom) / 2 - (row.y + row.bottom) / 2) < 1.5, line: line.width > innerWidth - 90, inside: low.bottom <= innerHeight + 0.5, queue: q.bottom <= low.top + 0.5 };
  });
  check(Object.values(g).every(Boolean), `${width} x ${height}: the cover whole above the controls, the footer in the corners${Object.values(g).every(Boolean) ? "" : ` ${JSON.stringify(g)}`}`);
}
await p.setViewportSize(was);
await p.locator("[data-queue-toggle]").last().click();
await sleep(500);
await p.keyboard.press("Escape");
check(await p.locator(".full-player").isVisible() && await p.locator(".full-player-queue").evaluate((e) => !e.hasAttribute("data-open")), "Escape closes Up Next first");
await p.keyboard.press("Escape");
const seen = [];
for (let i = 0; i < 60; i++) { const t = await top(); if (t === null) break; seen.push(t); }
check(seen.some((t) => t > 0), "and then the player slides down", JSON.stringify(seen));
check(await until(async () => (await p.locator(".full-player").count()) === 0, 3000), "until it is gone");
await openIt();
await until(async () => (await top()) === 0, 3000);
await p.mouse.move(720, 250); await p.mouse.down(); await p.mouse.move(722, 300, { steps: 4 }); await p.mouse.move(724, 420, { steps: 6 });
check((await top()) > 100, "a drag down on the cover moves it");
await p.mouse.up();
check(await until(async () => (await p.locator(".full-player").count()) === 0, 3000), "and closes it");

// Pictures without the server: one never shown before
await p.evaluate(() => localStorage.setItem("ametone.offline.v1", JSON.stringify({ ...JSON.parse(localStorage.getItem("ametone.offline.v1") ?? "{}"), autoCopies: true, autoCopiesChosen: true, budgetGb: 1, offlineQuality: "original", kept: [] })));
await p.reload();
const kept = () => p.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open("ametone-offline-pictures");
  r.onupgradeneeded = () => r.transaction.abort();
  r.onerror = () => ok(0);
  r.onsuccess = () => { const q = r.result.transaction("p").objectStore("p").count(); q.onsuccess = () => { r.result.close(); ok(q.result); }; };
}));
check(await until(async () => (await kept()) === 6, 40000), "every track kept on the device has its picture, large and small", await kept());
const full = (u) => /\/covers\/|\/cover\b/.test(u.pathname) && !u.searchParams.has("s");
await ctx.route((u) => full(u), (r) => r.abort());
await p.getByText("Charlie", { exact: true }).first().click();
const whole = p.locator("[data-whole-cover]").first();
check(await until(async () => (await whole.count()) && (await whole.getAttribute("src")).startsWith("blob:") && await whole.evaluate((i) => i.naturalWidth >= 600)), "the player shows the kept picture when the server does not give it");
await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("ametone-offline-pictures"); r.onsuccess = () => { const t = r.result.transaction("p", "readwrite"); t.objectStore("p").clear(); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
await p.getByText("Alpha", { exact: true }).first().click();
check(await until(async () => p.evaluate(() => { const i = document.querySelector("[data-np-panel] img"); return !!i && /s=96|^blob:/.test(i.src) && i.naturalWidth > 0 && i.naturalWidth <= 96; })), "without one, the list's small picture instead of a note");

await browser.close();
finish(srv.stop);
