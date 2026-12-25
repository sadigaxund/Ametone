// The wide page with centred tabs (VIS-43), a custom tag as one box (IMP-84), the player as wide as the window (PLY-63),
// sliders that follow the pointer (SET-52), lines between groups only (SET-08) and no rain at first (BDP-02).
// Usage: AMETONE_PYTHON=<python> node frontend/tests/look-and-width-check.mjs
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("lookwidth");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60, 220);
await Promise.all([0, 1, 2].map((i) => srv.upload({ id: `lw${i}`, title: `Song ${i}`, audio: mp3 })));
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const SIGNED = { enabled: true, user: { id: "u1", name: "Tester", role: "admin" } };

async function page(width, height, { ls = {}, phone = false, signed = false } = {}) {
  const ctx = await newContext(browser, { viewport: { width, height }, serviceWorkers: "block", ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript((ls) => { for (const k in ls) if (localStorage.getItem(k) === null) localStorage.setItem(k, ls[k]); }, { "ametone.shared": "off", ...ls });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  if (signed) await p.route("**/config", async (r) => { const a = await r.fetch(), j = await a.json(); await r.fulfill({ response: a, json: { ...j, auth: { ...j.auth, ...SIGNED } } }); });
  return p;
}
const box = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, r: r.right, y: r.y, w: r.width, h: r.height }; });

async function widths() {
  for (const [w, list] of [[1280, 500], [1920, 850], [2560, 0]]) for (const signed of [false, true]) {
    const p = await page(w, 900, { signed }), seen = [];
    for (const view of ["library/all", "settings", "stats"]) {
      await p.goto(`${srv.base}/#/${view}`);
      const nav = p.getByRole("navigation", { name: "Main" });
      await nav.waitFor();
      await sleep(500);
      const n = await box(nav), logo = await box(p.locator("[data-topbar] a", { hasText: "Ametone" }));
      const page = await p.evaluate(() => document.documentElement.clientWidth);
      seen.push([Math.abs((n.x + n.r) / 2 - page / 2) < 1.5, n.x > logo.r + 20]);
      if (view === "library/all" && list) {
        await p.locator("[data-pick-index] [data-row-main]:visible").first().click();
        await p.locator("[data-np-panel]").waitFor();
        const l = await box(p.locator("[data-pick-index]:visible").first()), np = await box(p.locator("[data-np-panel]"));
        check(l.w >= list && l.r <= np.x, `${w} px: the list is ${Math.round(l.w)} px wide and ends before the player`);
      }
    }
    check(seen.every((s) => s.every(Boolean)), `${w} px${signed ? ", signed in" : ""}: tabs in the middle on every page, clear of the logo`);
    if (signed) check(await p.getByRole("button", { name: /^Account/ }).count() === 0, "  no account picture in the header");
    await p.context().close();
  }
  for (const w of [320, 360, 384, 430]) {
    const p = await page(w, 844, { phone: true }), at = [];
    for (const view of ["library/all", "study", "settings"]) {
      await p.goto(`${srv.base}/#/${view}`);
      await p.getByRole("navigation", { name: "Main" }).waitFor();
      await sleep(400);
      at.push(await p.evaluate(() => [...document.querySelectorAll("[data-topbar] [data-nav-list-item]")].map((t) => {
        const l = t.querySelector("[data-label]").getBoundingClientRect(), i = t.querySelector("svg").getBoundingClientRect(), b = t.getBoundingClientRect();
        return { x: Math.round(b.x), whole: l.width > 20 && l.x >= b.x - 0.5 && l.right <= b.right + 0.5 && b.right <= innerWidth, under: l.top >= i.bottom, mid: Math.abs((l.x + l.right) / 2 - (i.x + i.right) / 2) < 1 };
      })));
    }
    check(at.flat().every((t) => t.whole && t.under && t.mid), `phone ${w} px: all five names whole, under their icons`);
    check(at.every((a) => a.map((t) => t.x).join() === at[0].map((t) => t.x).join()), "  and no tab moves between the pages");
    await p.context().close();
  }
}

async function tags() {
  for (const phone of [true, false]) {
    const p = await page(phone ? 390 : 1280, 900, { phone });
    const id = (await (await fetch(`${srv.base}/library`)).json()).items[0].id;
    await p.goto(`${srv.base}/#/library/edit/${id}`);
    const sec = p.locator('section[aria-label="Custom tags"]'), add = sec.getByRole("button", { name: "Add" });
    await add.waitFor();
    await sleep(1200);
    const rows = [["Empty", []], ["Mood", ["Calm"]], ["Player", ["Ann", "Bo"]], ["Long", ["A long value that has to be cut on a phone somewhere"]], ["Many", ["Violin", "Piano", "Cello", "Double Bass", "Flute"]]];
    for (const [i, [k, vals]] of rows.entries()) {
      if ((await sec.locator("li").count()) <= i) await add.click();
      await sleep(250);
      const li = sec.locator("li").nth(i), v = li.locator("input").nth(1);
      await li.locator("input").first().fill(k);
      for (const x of vals) { await v.fill(x); await v.press("Enter"); }
    }
    await p.evaluate(() => document.activeElement?.blur());
    await sleep(300);
    const got = await sec.locator("li").evaluateAll((l) => l.slice(0, 5).map((e) => {
      const r = (x) => x.getBoundingClientRect(), mid = (x) => r(x).y + r(x).height / 2, icon = e.querySelector(":scope > button svg"), chips = [...e.querySelectorAll(".flex-wrap > :not(input)")];
      return { h: r(e).height, name: Math.abs(mid(e.querySelector("input")) - mid(e)), x: Math.abs(mid(icon) - mid(e)), inside: r(e).right - r(e.querySelector(":scope > button")).right, bw: r(e.querySelector(":scope > button")).width,
        spare: chips.length ? r(e).bottom - Math.max(...chips.map((c) => r(c).bottom)) : 0, sticks: chips.some((c) => r(c).right > r(e.querySelector(":scope > button")).x) };
    }));
    const at = phone ? "phone" : "computer", [empty, one, , long, many] = got;
    check(Math.abs(empty.h - one.h) <= 1 && Math.abs(long.h - one.h) <= 1 && many.h > one.h + 15, `${at}: a tag is one line high until its values need more (${got.map((g) => Math.round(g.h)).join(", ")})`);
    check(got.every((g) => g.spare <= 8 && !g.sticks), `${at}: no empty line under the values, none under the ×`);
    check(got.every((g) => g.name < 1.5 && g.x < 1.5 && g.inside >= 0 && g.inside <= 2 && g.bw >= 31), `${at}: name and × in the middle of the height, the × inside the box`);
    await p.context().close();
  }
}

async function player() {
  for (const scale of ["100", "150", "200"]) {
    const p = await page(1440, 860, { ls: { "ametone.uiScale": scale } });
    await p.goto(`${srv.base}/#/library/all`);
    await p.locator("[data-pick-index] [data-row-main]:visible").first().click();
    await p.getByRole("button", { name: "Open Player" }).first().click();
    const d = p.locator("[role=dialog][data-player]");
    await d.waitFor();
    await sleep(700);
    const b = await box(d);
    check(b.x <= 0 && b.r >= 1440, `player at ${scale} %: from ${Math.round(b.x)} to ${Math.round(b.r)} of 1440 px`);
    await p.context().close();
  }
}

async function display() {
  const p = await page(1280, 900);
  await p.goto(`${srv.base}/#/settings`);
  const rain = p.getByRole("radiogroup", { name: "Rain" });
  await rain.waitFor();
  check(await rain.getByRole("radio", { name: "Off" }).isChecked() && !(await p.getByRole("switch", { name: "Ripples" }).isChecked()), "a new device: Rain and Ripples are off");
  const lines = await p.evaluate(() => {
    const s = document.querySelector("#settings-display section"), n = {};
    for (const e of s.querySelectorAll("div")) if (parseFloat(getComputedStyle(e).borderBottomWidth) && !e.closest("[role=radiogroup], button, label") && e.parentElement.classList.contains("divide-y")) {
      const y = e.getBoundingClientRect().bottom; n[Math.round(y)] = e.textContent.slice(0, 20);
    }
    return Object.values(n);
  });
  check(lines.length === 5, `lines between groups only: under ${lines.join(" | ")}`);
  await p.getByRole("radiogroup", { name: "Colour" }).locator("label", { hasText: "Custom" }).click();
  for (const [name, most] of [["Reaction", 2], ["Hue", 2]]) {
    const s = p.getByRole("slider", { name, exact: true });
    await s.scrollIntoViewIfNeeded();
    const b = await box(s), from = b.x + b.w * 0.2, y = b.y + b.h / 2, off = [];
    await s.evaluate((e) => {
      window.gaps = []; window.hues = new Set(); let t = performance.now(), on = (window.watching = true);
      const f = (n) => { window.gaps.push(n - t); t = n; window.hues.add(document.documentElement.style.getPropertyValue("--color-primary")); if (window.watching && on) requestAnimationFrame(f); };
      requestAnimationFrame(f); e.dataset.probe = "";
    });
    await p.mouse.move(from, y);
    await p.mouse.down();
    for (let i = 0; i <= 60; i++) {
      const x = from + i * 2.3;
      await p.mouse.move(x, y);
      off.push(await s.evaluate((e, x) => { const r = e.getBoundingClientRect(), k = parseFloat(getComputedStyle(e).getPropertyValue("--slider-thumb")) || 0; const f = (e.value - e.min) / (e.max - e.min); const t = k < 4 ? 16 : k; return Math.abs(r.x + t / 2 + f * (r.width - t) - x); }, x));
    }
    await p.mouse.up();
    const { long, hues } = await p.evaluate(() => { window.watching = false; return { long: Math.max(...window.gaps.slice(2)), hues: window.hues.size }; });
    const drift = Math.max(...off) - Math.min(...off);
    check(drift <= most * 2, `${name}: the knob stays with the pointer (${drift.toFixed(1)} px between nearest and farthest, longest frame ${Math.round(long)} ms${name === "Hue" ? `, ${hues} colours` : ""})`);
    if (name === "Hue") {
      await sleep(300);
      const end = await p.evaluate(() => [JSON.parse(localStorage["ametone.backdrop"]).accentHue, parseFloat(document.documentElement.style.getPropertyValue("--color-primary").match(/([\d.]+)\)$/)[1])]);
      check(hues > 3 && Math.abs(end[0] - end[1]) < 0.2, `  the page's colour follows while dragging and ends on the last value (${end.join(" / ")})`);
    }
  }
  await p.context().close();
}
const wait = await Promise.allSettled([widths().then(player), tags().then(display)]);
for (const w of wait) if (w.status === "rejected") check(false, String(w.reason).slice(0, 400));
await browser.close();
finish(srv.stop);
