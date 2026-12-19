// PHN-38: at a page's end only the content stretches and springs back; the background, the top bar and the player stay, and
// nothing happens in the middle, on a slider, in a sheet or with reduced motion.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/stretch-check.mjs   (a fresh `npm run build`)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("stretch");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 5);
await Promise.all(Array.from({ length: 16 }, (_, i) => srv.upload({ id: `st${i}`, title: `Song ${i}`, audio: mp3 })));
const browser = await chromium.launch({ args: ["--mute-audio"] });
async function open(reducedMotion) {
  const ctx = await newContext(browser, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, serviceWorkers: "block", reducedMotion });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.stretch", "on"); localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.backdrop", '{"look":"none"}'); });
  const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const drag = async (x, y, dy, steps = 10) => { await touch("touchStart", x, y); for (let i = 1; i <= steps; i++) { await touch("touchMove", x, y + (dy * i) / steps); await sleep(16); } await sleep(60); };
  const look = () => p.evaluate(() => { const m = document.getElementById("app-main"), t = new DOMMatrix(getComputedStyle(m).transform); const box = (s) => document.querySelector(s)?.getBoundingClientRect(); const kid = m.querySelector("[data-page]:not([hidden])") ?? m.firstElementChild; return { by: t.d, bar: box("[data-pane=bar]").top, back: box(".backdrop")?.top ?? 0, first: kid.getBoundingClientRect().top, left: m.getAttribute("style") ?? "" }; });
  const to = (end) => p.evaluate((end) => { const m = document.getElementById("app-main"), s = getComputedStyle(m).overflowY === "auto" ? m : document.documentElement; s.scrollTo({ top: end === "bottom" ? s.scrollHeight : end === "middle" ? (s.scrollHeight - s.clientHeight) / 2 : 0, behavior: "instant" }); }, end);
  return { ctx, p, touch, drag, look, to };
}
const { ctx, p, touch, drag, look, to } = await open("no-preference");
for (const [name, at] of [["Settings", "settings"], ["the Library", "library/all"]]) {
  await p.goto(`${srv.base}/#/${at}`);
  await sleep(1500);
  for (const [end, dy] of [["bottom", -260], ["top", 260]]) {
    await to(end);
    await sleep(250);
    const rest = await look();
    await drag(8, 400, dy);
    const held = await look();
    check(held.by > 1.025 && held.by < 1.086 && held.bar === rest.bar && held.back === rest.back, `${name}, ${end}: the content gives (${((held.by - 1) * 100).toFixed(1)} %), top bar and background stay`);
    await touch("touchEnd");
    await sleep(60);
    const back = await look();
    await sleep(500);
    const done = await look();
    check(back.by < held.by && done.by === 1 && Math.abs(done.first - rest.first) < 1 && !/transform|transition/.test(done.left), `${name}, ${end}: let go, it springs back and leaves nothing behind`, done.left);
  }
  await to("middle");
  await sleep(250);
  await drag(8, 400, -60);
  check((await look()).by === 1, `${name}: in the middle it only scrolls`);
  await touch("touchEnd");
  await sleep(700);
}
await p.goto(`${srv.base}/#/settings`);
await sleep(900);
const slider = p.locator("main input[type=range]:visible").last();
await to("bottom");
await sleep(200);
if (await slider.count()) {
  await slider.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const b = await slider.boundingBox();
  await drag(b.x + b.width / 2, b.y + b.height / 2, 0);
  check((await look()).by === 1, "a slider moves without it");
  await touch("touchEnd");
}
await p.goto(`${srv.base}/#/library/all`);
await sleep(900);
await to("top");
await p.getByRole("button", { name: "More actions for Song 3" }).first().tap();
await p.getByRole("dialog").waitFor();
await sleep(500);
await drag(190, 600, 40);
check((await look()).by === 1, "a sheet over the page does not stretch the page");
await touch("touchEnd");
await ctx.close();
const r = await open("reduce");
await r.p.goto(`${srv.base}/#/settings`);
await sleep(1300);
await r.to("bottom");
await r.drag(8, 400, -260);
check((await r.look()).by === 1, "reduced motion: nothing stretches");
await browser.close();
finish(srv.stop);
