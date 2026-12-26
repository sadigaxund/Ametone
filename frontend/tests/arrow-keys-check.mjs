// NAV-8 to NAV-12, PLY-58, VIS-41: the arrows move the selection on a TV and, after Tab, on a computer. On the demo library.
//   node frontend/tests/arrow-keys-check.mjs [url of a running --demo server]
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO, loadPlaywright, newContext, reporter, sleep } from "./guard-lib.mjs";

const { check, finish } = reporter();
let base = process.argv[2], server, dir;
if (!base) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-keys-"));
  const env = { ...process.env, AMETONE_NO_DEFAULT_PLUGINS: "1", AMETONE_NO_PLUGIN_UPDATE: "1" };
  for (const k of ["SAVE_DIRECTORY", "REMOTE_URLS", "AMETONE_PLUGINS"]) delete env[k];
  base = "http://127.0.0.1:8797";
  server = spawn(process.env.AMETONE_PYTHON || "python3", [path.join(REPO, "backend/main.py"), "--demo", "--cache-dir", dir, "--host", "127.0.0.1", "--port", "8797"], { env, stdio: "ignore" });
  process.on("exit", () => server.kill()); // also when a step throws
  for (let i = 0; i < 480; i++) // the demo library's audio is made first
    { try { if ((await fetch(`${base}/config`)).ok) break; } catch { /* not yet */ } await sleep(500); }
}
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

async function open(tv, width, height) {
  const ctx = await newContext(browser, { serviceWorkers: "block", viewport: { width, height } });
  await ctx.addInitScript((tv) => {
    if (tv) window.ametoneTv = true;
    localStorage.setItem("ametone.shared", "off");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.rain", "off");
    localStorage.setItem("ametone.backdrop", JSON.stringify({ look: "none" }));
  }, tv);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => check(false, `page error: ${e.message}`));
  await p.goto(`${base}/#/library`);
  await p.waitForSelector("[data-pick-index]");
  await sleep(900);
  return p;
}
const at = (p) => p.evaluate(() => {
  const e = document.activeElement, box = document.querySelector("[data-key-at]"), r = box?.getBoundingClientRect(), row = e?.closest("[data-pick-index]");
  const bar = document.querySelector("[data-player-bar][data-pane]")?.getBoundingClientRect(), top = document.querySelector("header[data-pane=bar]").getBoundingClientRect();
  return { index: row ? Number(row.dataset.pickIndex) : null, main: !!e?.matches("[data-row-main]"), label: e?.getAttribute("aria-label") ?? "", tag: e?.tagName, value: e?.value,
    w: r?.width, rowW: row?.getBoundingClientRect().width, clear: !r || !row || (r.top >= top.bottom - 1 && r.bottom <= (bar ? bar.top : innerHeight) + 1),
    menu: !!document.querySelector("[role=menu]"), dialog: !!document.querySelector("[data-player][role=dialog]"), role: e?.getAttribute("role") ?? "" };
});
const press = async (p, ...keys) => { for (const k of keys) { await p.keyboard.press(k); await sleep(40); } return at(p); };

/** From every stop press the four arrows; what no arrow ever reaches is a dead end. */
async function walk(p, hash, name) {
  await p.evaluate((h) => { location.hash = h; }, hash);
  await sleep(1100);
  const missed = await p.evaluate(async () => {
    const vis = (e) => { const b = e.matches("[data-row-main]") ? e.parentElement : e.matches("input[type=radio],input[type=checkbox]") ? e.closest("label") ?? e : e; return b.offsetWidth > 3 && b.offsetHeight > 3 && !e.closest("[inert],[hidden]") && !e.matches(":disabled,[aria-disabled=true],[aria-hidden=true],[type=file]") && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
    const all = () => [...document.querySelectorAll("a[href],button,input,textarea,select,[role=slider]")].filter(vis);
    const key = (k) => { const t = document.activeElement ?? document.body; t.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); };
    const start = document.activeElement, seen = new Set([start]), queue = [start];
    while (queue.length && seen.size < 260) {
      const from = queue.shift();
      for (const k of ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"]) {
        from.focus({ preventScroll: true });
        if (/^(text|search|url|password|tel)$/.test(from.type ?? "") && from.setSelectionRange) from.setSelectionRange(k === "ArrowLeft" ? 0 : from.value.length, k === "ArrowLeft" ? 0 : from.value.length);
        const y = document.scrollingElement;
        for (let i = 0; i < 12; i++) { const was = y.scrollTop; key(k); if (document.activeElement !== from || y.scrollTop === was) break; }
        const to = document.activeElement;
        if (to && to !== document.body && !seen.has(to)) { seen.add(to); queue.push(to); }
      }
    }
    return { n: seen.size, missed: all().filter((e) => !seen.has(e)).map((e) => `${e.tagName} ${e.getAttribute("aria-label") || e.textContent.trim().slice(0, 40) || e.type}`) };
  });
  check(missed.missed.length === 0, `${name}: all ${missed.n} stops reachable${missed.missed.length ? `, not: ${missed.missed.slice(0, 12).join(" | ")}` : ""}`);
}

{
  const p = await open(true, 960, 540);
  let s = await at(p);
  check(s.index === 0 && s.main, `TV: the first track is selected at the start (${s.index}, ${s.label})`);
  check(Math.abs(s.w - s.rowW) <= 1, `the outline is as wide as the row (${s.w} of ${s.rowW})`);
  s = await press(p, "Enter");
  await sleep(900);
  check(await p.evaluate(() => !!document.querySelector("[data-player-bar]")), "OK plays the track");
  let clear = true, inOrder = true;
  for (let i = 1; i <= 8; i++) { s = await press(p, "ArrowDown"); clear &&= s.clear; inOrder &&= s.index === i; }
  check(inOrder, `Down goes track by track (${s.index})`);
  check(clear, "the selected row is never under a bar");
  s = await press(p, "ArrowRight");
  check(s.index === 8 && !s.main && /avorite/.test(s.label), `Right: the heart (${s.label})`);
  s = await press(p, "ArrowRight");
  check(s.index === 8 && /More actions/.test(s.label), `Right again: the menu button (${s.label})`);
  await press(p, "Enter"); await sleep(300);
  s = await at(p);
  check(s.menu && s.role === "menuitem", `OK on it opens the menu, its first item selected (${s.role})`);
  await press(p, "Escape"); await sleep(300);
  s = await press(p, "ArrowDown");
  check(s.index === 9 && s.main, "Down from there: the next track");
  await p.keyboard.down("Enter"); await sleep(700); await p.keyboard.down("Enter"); await sleep(100); await p.keyboard.up("Enter"); await sleep(250);
  s = await at(p);
  check(s.menu && s.role === "menuitem", `holding OK opens the menu, its first item selected (${s.role})`);
  await p.evaluate(() => window.ametoneBack?.() ?? document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await sleep(500);
  s = await at(p);
  check(!s.menu && s.index === 9, `closing it returns to the track (${s.index})`);
  s = await press(p, "ArrowLeft");
  check(await p.evaluate(() => !!document.activeElement.closest("nav")), "Left: the sidebar");
  s = await press(p, "ArrowRight");
  check(s.index === 9 && s.main, "Right: back to the same track");
  await p.evaluate(() => document.querySelector("input[type=search]").focus());
  await p.keyboard.type("night"); await sleep(600);
  s = await press(p, "ArrowDown");
  check(s.index === 0 && s.main && s.clear, "Down from the search: the first result, in full view");
  const n = await p.evaluate(() => document.querySelectorAll("[data-page=library] [data-pick-index]").length);
  for (let i = 1; i < n; i++) s = await press(p, "ArrowDown");
  check(s.index === n - 1, "Down reaches the last result");
  s = await press(p, "ArrowDown", "ArrowDown", "ArrowDown");
  check(/^(Pause|Play)$/.test(s.label), `after it: the player (${s.label})`);
  s = await press(p, "ArrowUp");
  check(s.index === n - 1, "Up: back to the last result");
  await p.evaluate(() => window.ametoneMenu()); await sleep(900);
  s = await at(p);
  check(s.dialog && /^(Pause|Play)$/.test(s.label), `Menu key: the full player, Pause selected (${s.label})`);
  const time = () => p.evaluate(() => Number(document.querySelector("[data-player] [role=slider]").getAttribute("aria-valuenow")));
  s = await press(p, "ArrowUp");
  check(s.role === "slider", `Up: the seek bar (${s.role || s.label})`);
  const t0 = await time();
  await press(p, "ArrowUp"); s = await press(p, "ArrowDown");
  check(s.role === "slider" && (await time()) - t0 < 3, "passing over it moves nothing");
  await press(p, "Enter", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight"); await sleep(400);
  check((await time()) - t0 > 15, `after OK, Right moves the song (${((await time()) - t0).toFixed(1)} s)`);
  await press(p, "Enter"); s = await press(p, "ArrowDown");
  check(s.role !== "slider", "OK lets go");
  await p.evaluate(() => window.ametoneMenu()); await sleep(800);
  s = await at(p);
  check(!s.dialog && /^(Pause|Play)$/.test(s.label), `Menu key again closes it and selects the bar (${s.label})`);
  s = await press(p, "ArrowRight", "ArrowRight");
  check(s.label === "Close Player", `two steps to the right: × (${s.label})`);
  s = await press(p, "ArrowUp");
  check(s.index !== null && s.main, "Up: back to the list");
  await p.evaluate(() => window.ametoneMenu()); await sleep(800); await press(p, "Escape"); await sleep(900);
  s = await at(p);
  check(!s.dialog && s.index !== null, "closed with Back or Esc: the selection is where it was");
  await p.evaluate(() => window.ametoneMenu()); await sleep(800); await p.evaluate(() => window.ametoneMenu()); await sleep(900);
  check(/^(Pause|Play)$/.test((await at(p)).label), "the bar starts on Pause, not on × again");
  await press(p, "ArrowRight", "ArrowRight", "Enter"); await sleep(600);
  check(await p.evaluate(() => !document.querySelector("[data-player-bar][data-pane]") && !!document.querySelector("[data-key-at]")), "OK on × closes the player, something is still selected");
  await p.context().close();
}
{
  const p = await open(false, 1200, 760);
  await p.locator("[data-row-main]").filter({ hasText: "Lighthouse Keeper" }).first().click(); await sleep(900);
  await p.evaluate(() => document.activeElement.blur());
  const has = () => p.evaluate(() => !!document.querySelector("[data-key-at]"));
  const y = () => p.evaluate(() => document.scrollingElement.scrollTop);
  const y0 = await y();
  await press(p, "ArrowDown"); await sleep(300);
  check(!(await has()) && (await y()) > y0, "computer: before Tab the arrows scroll, nothing is outlined");
  await press(p, "Tab");
  check(await has(), "after Tab there is a selection");
  await p.evaluate(() => document.querySelector("[data-pick-index] [data-row-main]").focus());
  const s = await press(p, "ArrowDown");
  check(s.index === 1 && s.main && Math.abs(s.w - s.rowW) <= 1, `the arrows move it, as wide as the row (${s.index})`);
  await press(p, "Escape");
  check(!(await has()), "Esc ends it");
  await press(p, "Tab"); await p.mouse.click(5, 400);
  check(!(await has()), "a mouse click ends it");
  await p.context().close();
}
{
  // Signed out: the sign-in screen, which has no page of its own around it.
  const ctx = await newContext(browser, { serviceWorkers: "block", viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => { window.ametoneTv = true; });
  const p = await ctx.newPage();
  await p.route("**/config", async (r) => { const res = await r.fetch(); const c = await res.json(); await r.fulfill({ json: { ...c, auth: { enabled: true, user: null } } }); });
  await p.goto(`${base}/#/library`); await sleep(2500);
  check(await p.evaluate(() => !!document.querySelector("[data-key-at]")), "sign-in: something is selected");
  await walk(p, "/library", "Sign-in");
  await ctx.close();
}
{
  // NAV-9: a section picked in Settings' index is where Right goes, and the open tab's press starts the page over.
  const p = await open(true, 960, 540);
  await p.evaluate(() => { location.hash = "/settings"; }); await sleep(1000);
  const where = () => p.evaluate(() => ({ card: document.activeElement.closest("[id^=settings-]")?.id ?? "", name: document.activeElement.getAttribute("aria-label") || document.activeElement.textContent.slice(0, 30) || document.activeElement.value }));
  const count = await p.evaluate(() => document.querySelectorAll('nav[aria-label="Settings sections"] :is(a, button)').length);
  const ids = await p.evaluate(() => [...document.querySelectorAll("[id^=settings-]")].map((c) => c.id));
  for (let i = 0; i < count; i++) {
    await p.evaluate((i) => document.querySelectorAll('nav[aria-label="Settings sections"] :is(a, button)')[i].focus(), i);
    await press(p, "Enter"); await sleep(i % 2 ? 1700 : 150); // with the scroll done, and in the middle of it
    await press(p, "ArrowRight");
    const w = await where(), y = await p.evaluate(() => { const r = document.querySelector("[data-key-at]").getBoundingClientRect(); return r.top > 50 && r.bottom < innerHeight; });
    check(w.card === ids[i] && y, `Settings: ${ids[i]} picked, Right goes into it (${w.card || "elsewhere"}: ${w.name})`);
  }
  await press(p, "ArrowDown"); const kept = await where();
  await p.evaluate(() => document.querySelector('nav[aria-label="Settings sections"] :is(a, button)').focus());
  await press(p, "ArrowRight");
  check((await where()).name === kept.name, "nothing picked: Right goes back to where it was");
  await p.evaluate(() => { location.hash = "/library"; }); await sleep(900);
  await p.evaluate(() => document.querySelector("[data-pick-index='9'] [data-row-main]").focus());
  await p.evaluate(() => document.querySelector('header [aria-current="page"]').focus());
  await press(p, "Enter"); await sleep(700);
  check((await press(p, "ArrowDown")).index === 0, "the open tab pressed: Down starts at the first track");
  await p.context().close();
}
{
  // OK whose release never came: the next key works (a remote was dead for good).
  const p = await open(true, 960, 540);
  await press(p, "ArrowDown", "ArrowDown");
  const was = (await at(p)).index;
  await p.keyboard.down("Enter"); await sleep(100);
  await p.evaluate(() => window.addEventListener("keyup", (e) => e.stopImmediatePropagation(), { capture: true, once: true }));
  check((await press(p, "ArrowDown")).index === was + 1, "OK never released: the arrows still work");
  await p.keyboard.up("Enter");
  await p.context().close();
}
{
  // A large library: a press looks only at the tracks near the screen (480 tracks took 1.5 s a press, 12 s on a TV).
  const p = await open(true, 960, 540);
  await p.route(/\/library(\?.*)?$/, async (r) => {
    const a = await r.fetch(), j = await a.json();
    if (j.items) j.items = Array.from({ length: 15 }, (_, k) => j.items.map((t) => (k ? { ...t, id: t.id + k * 10000, track_id: `${t.track_id}x${k}`, youtube_id: `${t.youtube_id}x${k}` } : t))).flat();
    await r.fulfill({ json: j });
  });
  await p.reload();
  await p.waitForSelector("[data-pick-index='479']", { state: "attached" }); await sleep(900);
  const ms = await p.evaluate(async () => {
    const all = [];
    for (let i = 0; i < 8; i++) {
      const t = performance.now();
      for (const type of ["keydown", "keyup"]) document.activeElement.dispatchEvent(new KeyboardEvent(type, { key: "ArrowDown", bubbles: true, cancelable: true }));
      all.push(performance.now() - t);
      await new Promise((r) => setTimeout(r, 60));
    }
    return all.sort((a, b) => a - b)[4];
  });
  check(ms < 100, `480 tracks: a press takes ${ms.toFixed(0)} ms`);
  await p.evaluate(() => document.querySelector("[data-pick-index='470'] [data-row-main]").focus());
  check((await press(p, "ArrowDown", "ArrowDown")).index === 472, "far down a long list: Down goes on row by row");
  await press(p, "ArrowLeft");
  check((await press(p, "ArrowRight")).index === 472, "and coming back finds the same row");
  await p.context().close();
}
await Promise.all([["/library", "Library"], ["/library/favorites", "Favorites"], ["/stats", "Stats"], ["/settings", "Settings"], ["/import", "Import"]].map(async ([hash, name]) => {
  const p = await open(true, 960, 540);
  await walk(p, hash, name);
  await p.context().close();
}));
finish(async () => { await browser.close(); server?.kill(); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });
