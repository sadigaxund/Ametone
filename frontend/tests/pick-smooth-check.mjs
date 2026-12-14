// Picking a list in the Library's sources (VIS-26): on a phone the picker closes smoothly while the list is built,
// and every way to a list shows the right one, at its top, without the list open before flashing up.
//
//   python3 backend/main.py --demo --host 127.0.0.1 --port 8743
//   node frontend/tests/pick-smooth-check.mjs [baseUrl]            (default http://127.0.0.1:8743)
// Playwright as in preview-click-probe.mjs (PLAYWRIGHT=/abs/path/index.mjs). Exit code 1 when a check fails.
const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { chromium } = await import(PW);
const BASE = process.argv[2] ?? "http://127.0.0.1:8743";
let failed = 0;
const check = (ok, what, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `  (${JSON.stringify(detail)})`}`); if (!ok) failed++; };
const browser = await chromium.launch({ args: ["--mute-audio"] });

async function open(phone) {
  const ctx = await browser.newContext({ viewport: phone ? { width: 384, height: 832 } : { width: 1280, height: 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block" });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem("ametone.shared", "off"); localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")); });
  await p.goto(`${BASE}/#/library`);
  await p.waitForTimeout(2500);
  return p;
}
const title = (p) => p.evaluate(() => [...document.querySelectorAll("#app-main header h1")].find((h) => h.offsetParent)?.textContent ?? "Browse");
const toggle = (p) => p.locator(".sources-toggle button[aria-expanded]").first();
/** Press a source by its name; the picker's height at every frame until it is closed. */
const pick = (p, name) => p.evaluate(async (name) => {
  const nav = document.querySelector('nav[aria-label="Library sources"]'), region = nav.closest("[role=region]");
  const el = [...nav.querySelectorAll("*")].find((e) => !e.children.length && e.textContent.trim() === name);
  const t0 = performance.now(), frames = [];
  (el.closest("button,[role=button]") ?? el).click();
  await new Promise((done) => { const f = () => { const t = performance.now() - t0; frames.push([t, region?.getBoundingClientRect().height ?? 0]); if (t < 900) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
  return { drawn: frames.filter((x, i) => i && x[1] !== frames[i - 1][1]).length, gap: Math.round(Math.max(...frames.slice(1).map((x, i) => x[0] - frames[i][0]))) };
}, name);

{
  const p = await open(true);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  for (const name of ["Favorites", "Browse", "Favorites", "Browse"]) {
    await toggle(p).click();
    await p.waitForTimeout(900);
    const r = await pick(p, name);
    check(r.drawn >= 5 && (await title(p)) === name, `phone, 4x slower: ${name} opens, the picker closes in ${r.drawn} frames (longest wait ${r.gap} ms)`, r);
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await p.evaluate(() => document.getElementById("app-main").scrollTo(0, 900));
  await p.evaluate(() => (location.hash = "#/library/favorites"));
  await p.waitForTimeout(800);
  check((await p.evaluate(() => document.getElementById("app-main").scrollTop)) === 0, "a list starts at its top");
  check(!p.errors.length, "phone: no page errors", p.errors);
  await p.context().close();
}
{
  const p = await open(false);
  await pick(p, "Favorites");
  check((await title(p)) === "Favorites", "computer: Favorites from the sidebar", await title(p));
  await pick(p, "Unresolved");
  check((await title(p)) === "Unresolved", "Unresolved from the sidebar", await title(p));
  await p.goBack();
  await p.waitForTimeout(500);
  check((await title(p)) === "Favorites", "Back shows the list before", await title(p));
  await pick(p, "Favorites"); // the list that is open already
  await pick(p, "Browse");
  await p.evaluate(() => (location.hash = "#/stats"));
  await p.waitForTimeout(1200);
  const seen = await p.evaluate(async () => {
    const seen = [];
    location.hash = "#/library/favorites";
    const t0 = performance.now();
    await new Promise((done) => { const f = () => { const main = document.querySelector('nav[aria-label="Library sources"]'); if (main?.offsetParent) seen.push([...document.querySelectorAll("#app-main header h1")].find((h) => h.offsetParent)?.textContent ?? "Browse"); if (performance.now() - t0 < 900) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    return [...new Set(seen)];
  });
  check(seen.length === 1 && seen[0] === "Favorites", "from Stats to a list: only that list is seen", seen);
  check(!p.errors.length, "computer: no page errors", p.errors);
}
await browser.close();
console.log(failed ? `${failed} failed` : "all checks passed");
process.exit(failed ? 1 : 0);
