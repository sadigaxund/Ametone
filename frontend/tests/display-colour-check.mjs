// Guard for BDP-03 and VIS-27: Settings › Display › Colour has the same four options with every background, none cut
// short; a stored or linked "image" colour (gone 2026-12-14) shows as Native; an (i) text that lists options puts
// each on its own line, in the hover text (computer) and in the popup (phone).
// Usage: npm run build; node frontend/tests/display-colour-check.mjs [screenshot dir]
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const shots = process.argv[2];
const { chromium } = await loadPlaywright();
const { check: is, finish } = reporter();
const check = (msg, ok, seen = "") => is(ok, ok ? msg : `${msg} ${seen}`);
const be = await startBackend("colour");
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  for (const phone of [false, true]) {
    const name = phone ? "phone" : "computer";
    const ctx = await newContext(browser, phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => {
      if (!sessionStorage.seeded) localStorage.setItem("ametone.backdrop", JSON.stringify({ look: "image", accent: "image" }));
      sessionStorage.seeded = "1";
    });
    const page = await ctx.newPage();
    await page.goto(`${be.base}/#/settings`);
    const group = page.getByRole("radiogroup", { name: "Colour" }).first();
    await group.waitFor({ timeout: 15000 }).catch(async () => {
      await page.getByText("Display", { exact: true }).first().click();
      await group.waitFor({ timeout: 8000 });
    });
    const labels = await group.evaluate((g) => [...g.querySelectorAll("input[type=radio], [role=radio]")].map((r) => {
      const b = r.closest("label") ?? r, text = [...b.querySelectorAll("span")].filter((e) => e.innerText?.trim());
      return { t: b.innerText.trim(), cut: text.some((e) => e.scrollWidth > e.clientWidth + 1), on: String(r.checked ?? r.getAttribute("aria-checked")) };
    }));
    check(`${name}: four options with a picture behind the page`, labels.map((l) => l.t).join() === "Native,Cover,RGB,Custom", JSON.stringify(labels));
    check(`${name}: none is cut short`, labels.length > 0 && labels.every((l) => !l.cut));
    check(`${name}: a stored "image" colour is Native`, labels.find((l) => l.on === "true")?.t === "Native", JSON.stringify(labels));

    const tip = page.getByRole("button", { name: /The colour of buttons/ });
    if (phone) await tip.tap(); else await tip.hover();
    await sleep(900);
    const lines = await page.evaluate(() => {
      const box = document.querySelector("[data-radix-popper-content-wrapper]");
      const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) {
        if (!n.data.includes("• RGB")) continue;
        return ["• Native", "• Cover", "• RGB", "• Custom"].map((o) => {
          const r = document.createRange(), i = n.data.indexOf(o);
          r.setStart(n, i); r.setEnd(n, i + 1);
          const b = r.getBoundingClientRect();
          return [Math.round(b.left), Math.round(b.top)];
        });
      }
      return [];
    });
    check(`${name}: each option starts its own line`, lines.length === 4 && lines.every((l, i) => l[0] === lines[0][0] && (!i || l[1] > lines[i - 1][1])), JSON.stringify(lines));
    if (shots) {
      const b = await page.locator("[data-radix-popper-content-wrapper]").first().boundingBox();
      await page.screenshot({ path: path.join(shots, `colour-${name}.png`), clip: { x: Math.max(0, b.x - 60), y: Math.max(0, b.y - 20), width: Math.min(phone ? 380 : 620, b.width + 330), height: b.height + 110 } });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await be.stop?.();
}
finish();
