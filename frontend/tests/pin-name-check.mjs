// LIB-13: a pinned Browse card has a pin before its name, measured from pixels at 100, 125, 150 and 200 % and on a phone:
// its top meets the capitals, its head's bottom the baseline, and the name is centred on the card as without it.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/pin-name-check.mjs   (a fresh `npm run build`)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("pin-name");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 3);
const ARTISTS = ["Iris Malo", "Orla Hill", "Kites and Coast Together", "Mara Velde"];
await Promise.all(ARTISTS.map((artist, i) => srv.upload({ id: `pn${i}`, title: `Song ${i}`, artist, audio: mp3 })));
await srv.api("PUT", "/pins", { items: ARTISTS.slice(0, 3).map((value) => ({ field: "artist", value })) });
const browser = await chromium.launch({ args: ["--mute-audio"] });

/** Rows of the pin (accent) and of the name's letters (light), in screen pixels, from a picture of the name line. */
async function measure(p, card, dpr) {
  const t = card.locator(":is(button,span).truncate.font-medium");
  const b = await t.boundingBox(), c = await card.boundingBox();
  const vw = await p.evaluate(() => innerWidth), x = Math.max(0, b.x - 20);
  const clip = { x, y: b.y - 4, width: Math.min(vw, b.x + b.width + 20) - x, height: b.height + 8 };
  const shot = await p.screenshot({ clip }), png = shot.toString("base64");
  if (process.env.SHOTS) (await import("node:fs")).writeFileSync(`${process.env.SHOTS}/pin-${dpr}-${Math.round(b.x)}.png`, shot);
  const m = await p.evaluate(async ([png, dpr]) => {
    const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode();
    const cv = document.createElement("canvas"); cv.width = i.width; cv.height = i.height; const g = cv.getContext("2d"); g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, i.width, i.height).data, W = i.width, H = i.height, aw = [], tw = [], cols = [], lit = (n) => d[n] > 120 && d[n + 1] > 120 && d[n + 2] > 120;
    for (let y = 0; y < H; y++) {
      let a = 0, t = 0;
      for (let x = 0; x < W; x++) { const n = (y * W + x) * 4; if (d[n + 2] > 140 && d[n + 2] - d[n] > 60) a++; else if (d[n] > 120 && d[n + 1] > 120 && d[n + 2] > 120) { t++; cols.push(x); } }
      aw.push(a); tw.push(t);
    }
    // The letters' top and baseline: rows that most letters reach (round letters overshoot both by a little).
    const rowsOf = (w, part) => w.map((v, y) => [v, y]).filter(([v]) => v > Math.max(...w) * part).map(([, y]) => y);
    const pin = rowsOf(aw, 0), head = rowsOf(aw, 0.5), text = rowsOf(tw, 0.25);
    // The capitals' top from the first letter (a capital): lowercase l, d, t reach a little higher.
    const x0 = Math.min(...cols), has = (x) => Array.from({ length: H }, (_, y) => lit((y * W + x) * 4)).some(Boolean);
    let x1 = x0; while (x1 < W && has(x1 + 1)) x1++;
    const capTop = Array.from({ length: H }, (_, y) => y).find((y) => Array.from({ length: x1 - x0 + 1 }, (_, k) => lit((y * W + x0 + k) * 4)).some(Boolean));
    return { top: (pin[0] - capTop) / dpr, bottom: (head.at(-1) - text.at(-1)) / dpr, mid: (Math.min(...cols) + Math.max(...cols)) / 2 / dpr };
  }, [png, dpr]);
  return { ...m, off: clip.x + m.mid - (c.x + c.width / 2), cut: await t.evaluate((e) => e.scrollWidth > e.clientWidth) };
}

for (const [name, size, dpr, mobile] of [["computer 100%", 1280, 1, false], ["computer 125%", 1280, 1.25, false], ["computer 150%", 1280, 1.5, false], ["computer 200%", 1280, 2, false], ["phone", 412, 2.625, true]]) {
  const ctx = await newContext(browser, { viewport: { width: size, height: 900 }, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile, serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.backdrop", '{"look":"none"}'); localStorage.setItem("ametone.rain", "off"); });
  const p = await ctx.newPage();
  await p.goto(`${srv.base}/#/library/browse`);
  await p.locator('section[aria-label=Browse] [aria-label="Group by"] > *', { hasText: /^Artists/ }).first().click();
  await p.waitForSelector("[data-pinned]", { timeout: 15000 });
  await sleep(600);
  const cards = p.locator("[data-pinned]"), seen = [];
  for (let i = 0; i < (await cards.count()); i++) {
    const m = await measure(p, cards.nth(i), dpr);
    seen.push(m);
    check(Math.abs(m.top) <= 1 && Math.abs(m.bottom) <= 1, `${name}: pin ${i + 1} meets the capitals (${m.top.toFixed(1)}) and the baseline (${m.bottom.toFixed(1)})`);
  }
  const whole = seen.filter((m) => !m.cut);
  check(whole.length > 0 && whole.every((m) => Math.abs(m.off) <= 1), `${name}: whole names are centred on their cards (${whole.map((m) => m.off.toFixed(1)).join(", ")})`);
  const rest = await p.evaluate(() => [...document.querySelectorAll("[data-pinned] button[aria-pressed=true]")].map((b) => getComputedStyle(b).opacity));
  check(rest.length === 3 && rest.every((o) => o === "0"), `${name}: the round pin is not on the picture at rest`);
  check((await p.locator("[data-flip]:not([data-pinned])").count()) > 0 && !(await p.evaluate(() => [...document.querySelectorAll("[data-flip]:not([data-pinned]) .truncate.font-medium")].some((e) => getComputedStyle(e, "::before").content !== "none"))), `${name}: an unpinned card has no pin`);
  await ctx.close();
}
await browser.close();
finish(srv.stop);
