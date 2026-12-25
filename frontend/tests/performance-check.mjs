// SET-51: Performance Mode: what it turns off, what is greyed, and that every choice comes back.
//   node frontend/tests/performance-check.mjs <url of a running --demo server> [folder for screenshots]
import { loadPlaywright, newContext, reporter, sleep } from "./guard-lib.mjs";
const base = process.argv[2], out = process.argv[3];
const { check, finish } = reporter();
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
await Promise.all([[1280, 800], [390, 844]].map(async ([width, height]) => {
  const name = width > 600 ? "computer" : "phone";
  const ctx = await newContext(browser, { serviceWorkers: "block", viewport: { width, height } });
  await ctx.addInitScript(() => {
    localStorage.setItem("ametone.shared", "off");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => check(false, `page error: ${e.message}`));
  await p.goto(`${base}/#/library/all`);
  await p.locator("[data-pick-index] [data-row-main]").nth(1).click();
  await sleep(900);
  const moving = () => p.evaluate(async () => {
    const shape = () => [...document.querySelectorAll("header svg rect")].map((r) => r.getAttribute("height")).join();
    const seen = new Set();
    for (let i = 0; i < 8; i++) { seen.add(shape()); await new Promise((r) => setTimeout(r, 70)); }
    return { logo: seen.size > 1, endless: document.getAnimations().filter((a) => a.playState === "running" && a.effect.getComputedTiming().iterations === Infinity).length };
  });
  const state = () => p.evaluate(() => ({
    canvases: document.querySelectorAll(".backdrop canvas").length, glass: document.documentElement.dataset.glass ?? "",
    blur: [...document.querySelectorAll("*")].filter((e) => ["", "::before"].some((x) => /blur/.test(getComputedStyle(e, x || null).backdropFilter) && !/blur\(0px\)/.test(getComputedStyle(e, x || null).backdropFilter))).length,
    grey: document.querySelectorAll("[data-overridden][inert]").length,
    picked: [...document.querySelectorAll("#settings-display [data-state=checked], #settings-display [aria-checked=true], #settings-display input:checked")].filter((e) => e.getAttribute("aria-label") !== "Performance Mode").map((e) => e.textContent || e.value).join(),
  }));
  const m0 = await moving();
  check(m0.logo && m0.endless > 0, `${name}: off, the bars move`);
  await p.evaluate(() => { location.hash = "#/settings/display"; });
  const sw = p.getByRole("switch", { name: "Performance Mode" });
  await sw.waitFor();
  await sleep(600);
  const before = await state();
  check(before.canvases > 0 && before.glass === "frosted" && before.grey === 0, `${name}: off, everything is there`);
  await sw.click();
  await sleep(500);
  const on = await state(), m1 = await moving();
  check(on.canvases === 0 && on.glass === "" && on.blur === 0, `${name}: on, no background, rain, glass or blur (${JSON.stringify(on)})`);
  check(!m1.logo && m1.endless === 0, `${name}: nothing moves by itself (${JSON.stringify(m1)})`);
  check(on.grey === 2 && on.picked === before.picked, `${name}: the overridden rows are greyed with their choices`);
  if (out) await p.screenshot({ path: `${out}/performance-${name}.png` });
  await p.reload();
  await sw.waitFor();
  await sleep(600);
  check((await sw.isChecked()) && (await state()).canvases === 0, `${name}: kept after a restart`);
  await p.evaluate(() => { location.hash = "#/library/all"; });
  await sleep(700);
  if (out) await p.screenshot({ path: `${out}/performance-library-${name}.png` });
  await p.evaluate(() => { location.hash = "#/settings/display"; });
  await sw.click();
  await sleep(700);
  const after = await state();
  check(after.canvases === before.canvases && after.glass === before.glass && after.picked === before.picked, `${name}: off again, every choice is back`);
  await ctx.close();
}));
finish(() => browser.close());
