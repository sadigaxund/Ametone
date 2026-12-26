// VIS-30, VIS-31, PLY-56: text in fields, switch knobs, icons, the island's cover and the seek bar sit in the middle, or
// on the same edge, at 100, 125, 150 and 200 %, on large screens and on a phone. No symbol is typed as text.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/placement-check.mjs
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, newContext, REPO, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { check, finish } = reporter();
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const typed = walk(path.join(REPO, "frontend/src")).filter((f) => f.endsWith(".tsx") && !f.includes("/kit/")).flatMap((f) => fs.readFileSync(f, "utf8").split("\n").flatMap((l, i) =>
  /label: ["'][^\w\s"']{1,2}["']/.test(l) || /<(Button|button)\b[^>]*>\s*[^\w\s<>{}()&;"']{1,2}\s*<\//.test(l) ? [`${path.relative(REPO, f)}:${i + 1}`] : []));
check(!typed.length, `no symbol typed as a button's text ${typed.join(", ")}`);

const { chromium } = await loadPlaywright();
const srv = await startBackend("placement");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 60, 220);
for (const t of ["Alpha", "Bravo", "Charlie"]) await srv.upload({ id: `pl${t}`, title: t, audio: mp3 });
await srv.api("POST", "/playlists", { name: "Evening" });
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

/** Where the capitals' ink of a field or a button is, against its middle, in CSS pixels. */
async function inkOff(page, el, k) {
  await el.evaluate((e) => {
    if (e.matches("input")) { e.dataset.was = e.value; e.dataset.type = e.type; if (e.type !== "text") e.type = "text"; e.value = "HHHHH"; e.style.caretColor = "transparent"; return; }
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) if (n.data.trim()) { window.__was = [n, n.data]; n.data = "HHHHH"; return; }
  });
  const box = await el.boundingBox();
  const left = await el.evaluate((e) => (e.matches("input") ? parseFloat(getComputedStyle(e).paddingLeft) + 1 : (() => { const r = document.createRange(); r.selectNodeContents(window.__was[0]); return r.getBoundingClientRect().left - e.getBoundingClientRect().left; })()));
  const y = Math.floor(box.y); // whole pixels, so the picture is not resampled
  const clip = { x: Math.ceil(box.x + left), y, width: 34, height: Math.ceil(box.height) + 1 };
  const shot = async () => (await page.screenshot({ clip, animations: "disabled" })).toString("base64");
  const a = await shot();
  await el.evaluate((e) => { e.style.webkitTextFillColor = "transparent"; });
  const b = await shot();
  await el.evaluate((e) => {
    e.style.webkitTextFillColor = "";
    if (!e.matches("input")) return void (window.__was[0].data = window.__was[1]);
    e.value = e.dataset.was;
    if (e.dataset.type !== "text") e.type = e.dataset.type;
  });
  return page.evaluate(async ([a, b, h, k, y]) => {
    const read = async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const [p, q] = [await read(a), await read(b)], rows = [];
    for (let r = 0; r < p.height; r++) { let s = 0; for (let x = 0; x < p.width * 4; x++) s += Math.abs(p.data[r * p.width * 4 + x] - q.data[r * p.width * 4 + x]); rows.push(s); }
    const full = [...rows].sort((m, n) => n - m)[2], on = rows.map((s, i) => [s, i]).filter(([s]) => s > full * 0.15);
    if (!on.length) return null;
    const [t, u] = [on[0], on.at(-1)], top = t[1] + 1 - Math.min(1, t[0] / full), bot = u[1] + Math.min(1, u[0] / full);
    return (top + bot) / 2 / k - y - h / 2;
  }, [a, b, box.height, k, box.y - y]);
}

/** Every icon-only button's picture against the button's middle: outlines by their outline, filled shapes by weight. */
const weigh = () => Promise.all([...document.querySelectorAll("button, a, [role=radiogroup] > label")].filter((e) => e.checkVisibility() && e.querySelectorAll("svg").length === 1 && ![...e.childNodes].some((n) => n.textContent.trim() && (n.nodeType === 3 || n.getBoundingClientRect().width > 1))).map(async (e) => {
  const s = e.querySelector("svg"), R = e.getBoundingClientRect(), q = s.getBoundingClientRect();
  if (!q.width || q.width > 40 || Math.abs(R.width - R.height) > R.height * 0.6) return null;
  const c = s.cloneNode(true), cs = getComputedStyle(s), filled = cs.fill !== "none" && s.classList.contains("fill-current");
  for (const [n, v] of [["xmlns", "http://www.w3.org/2000/svg"], ["width", 240], ["height", 240], ["fill", cs.fill === "none" ? "none" : "#000"], ["stroke", cs.stroke === "none" ? "none" : "#000"]]) c.setAttribute(n, v);
  c.removeAttribute("class"); c.style.color = "#000";
  const i = new Image();
  i.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(c))}`;
  try { await i.decode(); } catch { return null; }
  const v = document.createElement("canvas"); v.width = v.height = 240;
  const g = v.getContext("2d"); g.drawImage(i, 0, 0);
  const d = g.getImageData(0, 0, 240, 240).data;
  let x = 0, y = 0, w = 0, L = 240, T = 240, Z = 0, B = 0;
  for (let k = 3, n = 0; k < d.length; k += 4, n++) { const X = n % 240, Y = Math.floor(n / 240); x += d[k] * X; y += d[k] * Y; w += d[k]; if (d[k] > 127) { L = Math.min(L, X); Z = Math.max(Z, X); T = Math.min(T, Y); B = Math.max(B, Y); } }
  if (!w) return null;
  const at = filled ? [(x / w + 0.5) / 240, (y / w + 0.5) / 240] : [(L + Z + 1) / 480, (T + B + 1) / 480];
  return { icon: [...s.classList].find((z) => z.startsWith("lucide-")) ?? "own", name: e.getAttribute("aria-label") ?? e.textContent, dx: q.x + at[0] * q.width - R.x - R.width / 2, dy: q.y + at[1] * q.height - R.y - R.height / 2 };
})).then((a) => a.filter(Boolean));

const SIZES = [["100 %", 1280, 900, 1], ["125 %", 1280, 900, 1.25], ["150 %", 1280, 900, 1.5], ["200 %", 1280, 900, 2], ["large screen", 2300, 1300, 1], ["phone", 390, 844, 3]];
const only = process.env.ONLY?.split(",");
async function size([label, width, height, k]) {
  const phone = width < 500;
  const ctx = await newContext(browser, { viewport: { width, height }, deviceScaleFactor: k, reducedMotion: "reduce", serviceWorkers: "block", bypassCSP: true, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.backdrop", '{"look":"none"}'); localStorage.setItem("ametone.shared", "off"); });
  const p = await ctx.newPage();
  const go = async (h) => { await p.goto(`${srv.base}/#/${h}`); await sleep(900); };
  const fields = [], icons = [], read = async () => {
    for (const f of await p.locator("input.px-3:not([type=checkbox],[type=radio],[type=range],[type=file])").all()) {
      if (!(await f.isVisible())) continue;
      await f.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await sleep(60);
      let b = await f.boundingBox();
      for (let n = 0, was; n < 12 && was !== b.y; n++) { was = b.y; await sleep(90); b = await f.boundingBox(); } // the page still loads
      let off = await inkOff(p, f, k);
      for (let n = 0; n < 3 && Math.abs(off) > 1; n++) { // the page grew after the field was put in the middle
        await sleep(500);
        await f.evaluate((e) => e.scrollIntoView({ block: "center" }));
        await sleep(100);
        off = await inkOff(p, f, k);
      }
      if (off !== null) fields.push([Math.round(b.height), +off.toFixed(2), await f.evaluate((e) => e.getAttribute("aria-label") || e.placeholder || e.id)]);
    }
  };
  const look = async () => { await sleep(200); icons.push(...await p.evaluate(weigh)); };
  // The pin on a round Browse picture: 2 px inside its edge, whatever the picture's size (LIB-13).
  await go("library/browse/artist");
  const pin = p.getByRole("button", { name: /(Pin|Unpin) .* Sidebar/ }).first();
  const rim = await pin.evaluate((e) => {
    const b = e.getBoundingClientRect(), round = [...e.parentElement.querySelectorAll("*")].find((x) => !e.contains(x) && x.offsetWidth > 50 && x.offsetWidth === x.offsetHeight && parseFloat(getComputedStyle(x).borderTopLeftRadius) > 25);
    if (!round) return null;
    const c = round.getBoundingClientRect(), R = c.width / 2;
    return R - Math.hypot(b.left + b.width / 2 - c.left - R, b.top + b.height / 2 - c.top - R) - b.width / 2;
  });
  check(rim !== null && rim > 1 && rim < 4, `${label}: the pin on a round picture sits ${rim?.toFixed(1)} px inside its edge`);
  await go("library");
  // The sidebar's group headings: the word starts where the row pictures start, the + centres over the rows' ⋮.
  if (phone) await go("library/sources");
  const side = await p.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Library sources"]')?.parentElement;
    if (!nav) return null;
    const mid = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
    const words = [...nav.querySelectorAll("[data-readable] h2")].map((h) => { const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().left; });
    const pics = [...nav.querySelectorAll("[data-row-main] > :first-child")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect().left);
    const dots = [...nav.querySelectorAll("button[aria-haspopup=menu] svg, button[aria-haspopup=dialog] svg")].filter((e) => e.getBoundingClientRect().width > 0).map(mid);
    const plus = [...nav.querySelectorAll("[data-readable] button svg")].map(mid);
    return { words, pics, dots, plus };
  });
  const near = (xs, ys) => xs.length > 0 && ys.length > 0 && xs.every((x) => ys.every((y) => Math.abs(x - y) <= 0.5));
  check(side && near(side.words, side.pics) && near(side.plus, side.dots), `${label}: sidebar headings start at the pictures and their + sits over the ⋮ ${JSON.stringify(side)}`);
  if (phone) await go("library");
  await p.evaluate(() => document.fonts.ready);
  await read();
  await p.getByText("Alpha", { exact: true }).first().click();
  await sleep(900);
  await look();

  // The island's cover, and the seek bar in the player that shows.
  if (phone) {
    const g = await p.evaluate(() => { const r = document.querySelector(".island").getBoundingClientRect(), c = document.querySelector(".island .island-cover").getBoundingClientRect(); return [c.left - r.left, c.top - r.top, r.bottom - c.bottom]; });
    check(Math.max(...g) - Math.min(...g) <= 0.5, `${label}: the island's cover has the same gap on three sides (${g.map((x) => x.toFixed(1))})`);
  }
  await p.getByRole("button", { name: "Pause", exact: true }).first().click(); // the end of a playing track starts the next
  await p.getByRole("button", { name: /open player|full player/i }).first().click();
  await sleep(700);
  await look();
  const bars = [];
  for (const at of [0, 1]) {
    await p.evaluate((x) => { const e = [...document.querySelectorAll('[role=slider][aria-label="Seek"]')].at(-1); e.focus(); e.dispatchEvent(new KeyboardEvent("keydown", { key: x ? "End" : "Home", bubbles: true })); }, at);
    await sleep(250);
    bars.push(...await p.evaluate(() => [...document.querySelectorAll('[role=slider][aria-label="Seek"]')].filter((e) => e.checkVisibility()).map((e) => {
      const g = e.closest("[role=group]"), t = g.nextElementSibling.getBoundingClientRect(), r = g.firstElementChild.getBoundingClientRect(), n = e.getBoundingClientRect();
      return [r.left - t.left, t.right - r.right, n.left - t.left, t.right - n.right];
    })));
  }
  check(bars.length > 1 && bars.every((b) => Math.abs(b[0]) <= 1.6 && Math.abs(b[1]) <= 1.6 && b[2] >= -0.5 && b[3] >= -0.5), `${label}: the seek bar ends where its times do, the knob inside (${bars.map((b) => b.map((x) => x.toFixed(1)).join("/")).join(" ")})`);
  await p.keyboard.press("Escape");
  await sleep(500);

  await go("library/browse");
  const before = icons.length;
  await look();
  check(icons.slice(before).some((i) => i.name === "Choose Custom Tags"), `${label}: the "+" of Browse is measured too`);
  await go("library/browse/artist/Tester");
  await look();
  await go("settings");
  await p.addStyleTag({ content: "[role=region][data-player-bar] { visibility: hidden !important; }" }); // it covers fields at the page's end
  await read();
  await look();
  if (phone) {
    const off = await p.evaluate(() => [...document.querySelectorAll("[data-phone]")].filter((e) => e.checkVisibility()).map((e) => { const r = e.firstElementChild.getBoundingClientRect(), c = e.firstElementChild.lastElementChild.getBoundingClientRect(); return { name: e.textContent.slice(0, 24), left: c.left - r.left, right: r.right - c.right, own: e.querySelector("input[type=range]") || c.width > r.width * 0.6 }; }).filter((x) => x.right > 1 || (x.own && x.left > 1)));
    check(!off.length, `${label}: wide controls start under their label and end at the row's edge ${JSON.stringify(off.slice(0, 3))}`);
    const uneven = await p.evaluate(() => [...document.querySelectorAll("main .text-xs, main p")].filter((e) => e.checkVisibility() && !e.children.length).map((e) => { const r = document.createRange(); r.selectNodeContents(e); return [e.textContent.slice(0, 40), [...r.getClientRects()].map((q) => q.width)]; }).filter(([, w]) => w.length > 1 && w.at(-1) < 0.45 * Math.max(...w)));
    check(!uneven.length, `${label}: texts of several lines have even lines ${JSON.stringify(uneven.slice(0, 3))}`);
  }
  const parts = []; // at 125 and 150 % the browser rounds a label by where the page is scrolled to: the better of two
  for (const b of (await p.locator("[role=radiogroup] > label:visible").all()).slice(0, 6)) { const off = []; for (const by of [0, 1]) { await b.evaluate((e, by) => { e.scrollIntoView({ block: "center" }); scrollBy(0, by); }, by); off.push(await inkOff(p, b, k)); } parts.push(+off.sort((x, y) => Math.abs(x) - Math.abs(y))[0].toFixed(2)); }
  check(parts.length > 3 && parts.every((o) => Math.abs(o) <= (k % 1 ? 0.95 : 0.6)), `${label}: labels in switch rows are in the middle (${[...new Set(parts)].join(" ")})`);
  const knobs = await p.evaluate(() => { const f = (e) => { const r = e.getBoundingClientRect(), n = e.firstElementChild.getBoundingClientRect(); return { on: e.dataset.state === "checked", g: [e.dataset.state === "checked" ? r.right - n.right : n.left - r.left, n.top - r.top, r.bottom - n.bottom] }; }; return [...document.querySelectorAll("button[role=switch]")].filter((e) => e.checkVisibility()).map(f); });
  const bad = knobs.filter((x) => Math.max(...x.g) - Math.min(...x.g) > 0.6);
  check(knobs.some((x) => x.on) && knobs.some((x) => !x.on) && !bad.length, `${label}: ${knobs.length} switches have even gaps, on and off ${JSON.stringify(bad.slice(0, 2))}`);
  const opens = p.getByRole("button", { name: /^Library opens on/ });
  await opens.scrollIntoViewIfNeeded();
  const field = await opens.boundingBox();
  await opens.click();
  await sleep(350);
  const list = await p.locator("[data-radix-popper-content-wrapper]").last().boundingBox();
  const want = Math.max(field.width, width >= 2240 ? 432 : 288);
  check(Math.abs(list.width - want) <= 1.5 && list.x >= 0 && list.x + list.width <= width, `${label}: the opened list is ${Math.round(list.width)} px for a ${Math.round(field.width)} px field`);
  await p.keyboard.press("Escape");
  await go("library");
  if (phone) await p.getByRole("button", { name: /Library sources|Browse/ }).first().click();
  await sleep(400);
  await p.getByRole("button", { name: "New Playlist" }).first().click();
  await sleep(500);
  await read();
  await look();
  const labels = [];
  for (const b of await p.locator("[role=dialog] button.h-10:has(.text-trim-cap)").all()) labels.push(+(await inkOff(p, b, k)).toFixed(2));
  check(labels.length > 1 && labels.every((o) => Math.abs(o) <= 0.6), `${label}: the dialog's button labels are in the middle (${labels.join(" ")})`);
  const high = Object.entries(Object.groupBy(fields, ([h]) => h)).map(([h, v]) => `${h} px: ${[...new Set(v.map((x) => (Math.abs(x[1]) > 0.75 ? `${x[1]} (${x[2]})` : x[1])))].join(" ")}`);
  check(fields.length > 3 && fields.every(([, o]) => Math.abs(o) <= (k % 1 ? 1.3 : 0.75)) && fields.filter(([, o]) => Math.abs(o) > 0.7).length <= fields.length / (k % 1 ? 2 : 4), `${label}: ${fields.length} fields, their text in the middle to 0.7 px (a device pixel more for up to half at 125 and 150 %) (${high.join(", ")})`);
  const off = icons.filter((i) => Math.abs(i.dx) > 0.75 || Math.abs(i.dy) > 0.75).map((i) => `${i.icon} "${i.name}" ${i.dx.toFixed(2)} ${i.dy.toFixed(2)}`);
  check(icons.length > 15 && !off.length, `${label}: ${icons.length} icon buttons, every icon in the middle ${[...new Set(off)].join(", ")}`);
  await ctx.close();
}
const list = SIZES.filter(([l]) => !only || only.includes(l));
await Promise.all([list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2)].map(async (half) => { for (const s of half) await size(s); }));
await browser.close();
finish(srv.stop);
