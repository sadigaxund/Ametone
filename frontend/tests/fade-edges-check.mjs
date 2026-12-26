// VIS-46: a sideways scroller's faded edge is as wide as what is hidden past it, up to its full width, at both edges.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/fade-edges-check.mjs   (a fresh `npm run build`; BROWSER=firefox)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const pw = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("fade");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 3);
await srv.upload({ id: "fade1", title: "Song", audio: mp3 });
const browser = await pw[process.env.BROWSER ?? "chromium"].launch();

/** Every overflowing scroller of the page, scrolled in steps: the width of both fades against what is hidden. */
const measure = () => {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return (async () => {
    const out = [];
    for (const el of document.querySelectorAll(".edge-fade-x")) {
      const most = el.scrollWidth - el.clientWidth;
      if (most < 30) continue;
      const c = getComputedStyle(el), gutter = el.offsetWidth - el.clientWidth - parseFloat(c.borderLeftWidth) - parseFloat(c.borderRightWidth);
      const full = 2 * rem, row = { what: el.getAttribute("aria-label") || el.innerText.slice(0, 24).replace(/\n/g, " "), most, worst: 0 };
      const probe = document.createElement("div");
      for (const x of [0, 6, 14, 20, 30, most / 2, most - 30, most - 14, most - 5, most]) {
        if (x < 0 || x > most) continue;
        el.scrollLeft = x;
        await frame();
        const at = Math.abs(el.scrollLeft), px = (name) => {
          const v = getComputedStyle(el).getPropertyValue(name);
          if (!v || c.maskImage === "none") return 0;
          el.parentElement.append(probe);
          probe.style.cssText = `position:absolute;width:${v.replace("var(--fade-edge)", getComputedStyle(el).getPropertyValue("--fade-edge") || "2rem")}`;
          const w = probe.getBoundingClientRect().width;
          probe.remove();
          return w;
        };
        const want = (hidden) => Math.min(full, Math.max(0, hidden - gutter));
        row.worst = Math.max(row.worst, Math.abs(px("--_fade-s") - want(at)), Math.abs(px("--_fade-e") - want(most - at)));
      }
      out.push(row);
    }
    return out;
  })();
};

for (const [name, size, mobile] of [["phone", { width: 390, height: 800 }, true], ["computer", { width: 900, height: 800 }, false]]) {
  const ctx = await newContext(browser, { viewport: size, hasTouch: mobile, ...(process.env.BROWSER === "firefox" ? {} : { isMobile: mobile }), serviceWorkers: "block" });
  await ctx.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.backdrop", '{"look":"none"}'); });
  const p = await ctx.newPage();
  let seen = 0;
  for (const hash of ["#/library/all", "#/settings/ambience", "#/settings/display", "#/import"]) {
    await p.goto(`${srv.base}/${hash}`);
    await p.reload();
    await sleep(1800);
    for (const r of await p.evaluate(measure)) {
      seen++;
      check(r.worst <= 1.5, `${name}, ${hash}, "${r.what}": the fade is as wide as what is hidden (off by ${r.worst.toFixed(1)} px at most)`);
    }
  }
  check(seen >= 2, `${name}: scrollers measured (${seen})`);
  await ctx.close();
}
await browser.close();
finish(() => srv.stop());
