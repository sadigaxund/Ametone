// Browse: the group of tracks without a tag shows its icon, never a track's picture (LIB-48), and a custom value with a
// comma is one group (IMP-48). At phone and computer width.
// Usage: AMETONE_PYTHON=<python> [AMETONE_UI_DIR=<build>] node frontend/tests/group-values-check.mjs [folder for screenshots]
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadPlaywright, reporter, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const shots = process.argv[2];
const srv = await startBackend("group-values");
const api = async (url, method, body) => {
  const r = await fetch(srv.base + url, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};
let browser;
try {
  const mp3 = path.join(srv.dir, "a.mp3"), jpg = path.join(srv.dir, "a.jpg");
  tone(mp3, 5);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=red:s=300x300", "-frames:v", "1", jpg]);
  const picture = (await import("node:fs")).readFileSync(jpg).toString("base64");
  for (const t of ["Bare", "Full"]) await srv.upload({ id: t, title: t, audio: mp3 });
  for (const it of (await api("/library", "GET")).items) {
    const full = it.title === "Full";
    await api(`/library/${it.id}`, "PATCH", {
      title: it.title, artists: full ? ["Ann"] : [], albums: full ? ["One"] : [], genres: full ? ["Rock"] : [], year: full ? "2001" : "",
      custom_tags: [{ key: "Label", value: "Smith, Jones & Co;Second" }], delimiter: ";", thumbnail_base64: picture,
    });
  }
  browser = await chromium.launch({ channel: "chromium" });
  for (const width of [1280, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: "block" });
    await ctx.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
    const p = await ctx.newPage();
    for (const [field, none] of [["album", "No Album"], ["artist", "No Artist"], ["genre", "No Genre"], ["year", "No Year"]]) {
      await p.goto(`${srv.base}/#/library/browse/${field}`);
      const card = p.locator('[data-flip="__none__"]');
      await card.waitFor();
      check((await card.locator("img").count()) === 0 && await card.locator("svg").first().isVisible(), `${width}: ${none} shows its icon on the card`);
      if (field !== "year") check((await p.locator("[data-flip]:not([data-flip=__none__]) img").count()) > 0, `${width}: the other ${field} group keeps its picture`);
      if (shots && field === "artist") await p.screenshot({ path: path.join(shots, `none-card-${width}.png`) });
      await card.getByText(none).first().click();
      const head = p.locator("main").getByRole("heading", { name: none }).first();
      await head.waitFor();
      check((await p.locator("header[data-pane=header] img").count()) === 0 && await p.locator("header[data-pane=header] svg").first().isVisible(), `${width}: ${none}'s own page shows no picture`);
      if (shots && field === "artist") await p.screenshot({ path: path.join(shots, `none-page-${width}.png`) });
    }
    await p.goto(`${srv.base}/#/library/browse/Label`);
    await p.locator("[data-flip]").first().waitFor();
    const groups = await p.locator("[data-flip]").evaluateAll((els) => els.map((e) => e.dataset.flip).filter((v) => v !== "~new").sort());
    check(groups.join("|") === "Second|Smith, Jones & Co", `${width}: a value with a comma is one group (${groups.join("|")})`);
    await ctx.close();
  }
} finally {
  await browser?.close();
  await srv.stop();
}
finish();
