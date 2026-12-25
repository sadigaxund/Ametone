// IMP-77, IMP-81, SHR, VIS-16, STA: the import pill and its list on both sizes, the preview's waiting state,
// the share dialog's first focus, switches on touch screens, story text contrast and the ended link's page.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/import-pill-check.mjs   (a fresh `npm run build`)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const site = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-plugin-"));
fs.mkdirSync(path.join(site, "ametone_guard-1.0.dist-info"));
fs.writeFileSync(path.join(site, "ametone_guard-1.0.dist-info", "METADATA"), "Metadata-Version: 2.1\nName: ametone-guard\nVersion: 1.0\n");
fs.writeFileSync(path.join(site, "ametone_guard-1.0.dist-info", "entry_points.txt"), "[ametone.sources]\nguard = ametone_guard:Source\n");
fs.writeFileSync(path.join(site, "ametone_guard.py"), `
import math, os, struct, time, wave
class NoMatch(RuntimeError):
    not_found = True
class Source:
    api, id, name, hint = 1, "guard", "Guard", "Paste a link or search"
    def item_id(self, url):
        return "g-" + url.split("/track/")[1] if "guard.test/track/" in url else None
    def info(self, url):
        n = url.split("/track/")[1]
        if n == "slow":
            time.sleep(3)
        return {"title": "Song " + n, "author": "Someone", "duration": 4}
    def search(self, q, limit):
        return [{"id": f"g-{i}", "url": f"https://guard.test/track/{i}", "title": f"Song {i}", "author": "Someone", "duration": 4} for i in ("missing", 1, 2, 3)]
    def fetch(self, url, dest_dir, item_id, progress):
        if url.endswith("missing"):
            raise NoMatch("nowhere")
        progress(50)
        time.sleep(3)
        out = os.path.join(dest_dir, item_id + ".wav")
        with wave.open(out, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
            w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(i / 10))) for i in range(22050 * 4)))
        return out
`);
const SHOTS = process.env.SHOTS; // a folder for pictures, when wanted
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("import-pill", { PYTHONPATH: site });
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const browser = await chromium.launch({ args: ["--mute-audio"] });
const seen = (l, timeout = 10000) => l.waitFor({ timeout }).then(() => true, () => false);
const shot = (pg, name) => SHOTS && pg.screenshot({ path: path.join(SHOTS, `${name}.png`) });
const post = (p, body) => fetch(srv.base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).then((r) => r.json());
const link = (n) => ({ url: `https://guard.test/track/${n}`, title: `Song ${n}`, author: "Someone", duration: 4 });

const p = await (await newContext(browser, { viewport: { width: 1280, height: 900 }, serviceWorkers: "block" })).newPage();
await p.goto(`${srv.base}/#/import`);
const pill = p.locator("[data-import-pill]");
check((await pill.count()) === 0, "no pill without an import");

// Waiting: a slow link says so in the preview card, with a spinner and no handles
const field = p.getByPlaceholder("Paste a link or search");
await field.fill("https://guard.test/track/slow");
await field.press("Enter");
check(await seen(p.locator("p[role=status]").filter({ hasText: "Looking up the link" }).first()), "the preview says what it waits for");
check((await p.getByRole("slider", { name: "Start time" }).count()) === 0, "without trim handles meanwhile");
const drawn = () => p.locator('[aria-label="Preview track"] canvas').evaluate((c) => c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some((v) => v));
check(await drawn(), "placeholder bars are drawn");
await shot(p, "waiting");
check(await seen(p.getByRole("slider", { name: "Start time" })), "the handles come with the track");
await p.getByRole("button", { name: "New", exact: true }).click();

// The pill: four links, one that no source has
await post("/import-queue", { items: ["missing", 1, 2, 3].map(link), later: false });
await p.reload();
check(await seen(pill.filter({ hasText: /Importing \d of 4/ })), "the pill counts the run, also after a reload");
// NTC: one pill at a time, in the middle; an import that loses its server never stands still on an old number
const tops = () => p.evaluate(() => [...document.querySelectorAll("[data-top-pill]")].map((e) => { const r = e.firstElementChild.getBoundingClientRect(); return { kind: e.dataset.topPill, mid: Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2), w: r.width, h: r.height, bottom: r.bottom }; }));
const pageTop = () => p.evaluate(() => document.querySelector("#app-main").firstElementChild.getBoundingClientRect().top);
const at = await pageTop();
await p.route("**/import-queue", (r) => r.abort());
check(await pill.waitFor({ state: "detached", timeout: 6000 }).then(() => true, () => false), "no answer from the import queue: no count that stands still");
await p.unroute("**/import-queue");
check(await seen(pill.filter({ hasText: /Importing \d of 4/ }), 8000), "and it is back by itself with the count");
await p.route("**/config", async (r) => { const a = await r.fetch(), d = await a.json(); await r.fulfill({ response: a, json: { ...d, library: { ...d.library, away: true } } }); });
await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
await p.reload();
check(await seen(p.locator("[data-top-pill=library]").getByText("Library Away")), "the library away takes the import's place");
let one = await tops();
check(one.length === 1 && one[0].mid <= 1 && Math.abs((await pageTop()) - at) < 1, "one pill, in the middle, and the page did not move", JSON.stringify(one));
check(await p.locator("[data-top-pill=library]").getByRole("button", { name: "Retry" }).isVisible(), "with Retry on it");
check(await p.locator("[data-top-pill=library] > div").evaluate((e) => {
  const [a, b] = [...e.querySelectorAll("button")].map((q) => q.getBoundingClientRect()), r = document.createRange(), box = e.getBoundingClientRect();
  r.selectNodeContents(e.querySelectorAll("button")[1]);
  const t = r.getBoundingClientRect();
  return t.left > b.left + 4 && t.right < b.right - 4 && a.right <= b.left + 1 && b.right <= box.right;
}), "Retry's word is inside its button, the button inside the pill");
await sleep(5200);
one = await tops();
check(one.length === 1 && Math.abs(one[0].w - one[0].h) <= 1 && one[0].mid <= 1, "after 5 seconds only its round icon is left, still in the middle", JSON.stringify(one));
await shot(p, "away-small");
await p.getByRole("button", { name: "Library Away. Show details" }).click();
check((await seen(p.getByText("Can't Reach the Music Folder"))) && (await p.getByRole("dialog").getByRole("button", { name: "Retry" }).isVisible()), "a press names the folder and offers Retry");
await shot(p, "away-details");
await p.unroute("**/config");
await p.getByRole("dialog").getByRole("button", { name: "Retry" }).click();
check(await seen(pill, 8000), "Retry with the library back: the import's pill is there again");
check((await tops()).length === 1, "alone");
await post("/import-queue", { items: [21, 22, 23, 24].map(link), later: false }); // enough left for the list below
await sleep(2500);
await pill.click();
const list = p.getByRole("dialog");
check(await seen(list.getByRole("region", { name: "Now" })), "its list shows the track coming in");
check(await seen(list.getByText("45%")), "with how far it is");
check(await seen(list.getByText("None of your sources has this song.")), "a song not found says why");
await shot(p, "panel");
await list.getByRole("button", { name: "Stop" }).click();
check(await seen(pill.filter({ hasText: "1 track not imported" }), 15000), "after Stop the failed one stays in the pill");
await shot(p, "failed");
if (!(await list.isVisible())) await pill.click();
await list.getByRole("button", { name: "Clear" }).click();
check(await pill.waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false), "Clear puts the pill away");

// The share dialog: the focus is on the picked duration
await p.goto(`${srv.base}/#/library`);
const row = p.getByText("Song 1", { exact: true }).first();
await row.waitFor();
await row.click({ button: "right" });
await p.getByRole("menuitem", { name: /^Share/ }).click();
await p.getByRole("button", { name: "Create Link" }).waitFor();
await sleep(300);
check((await p.evaluate(() => document.activeElement?.value)) === "24h", "the share dialog's focus is on the picked duration");
await shot(p, "share");
await p.keyboard.press("Escape");

// The phone: a sheet, 44 px switches
const m = await (await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" })).newPage();
await post("/import-queue", { items: [4, 5].map(link), later: false });
await m.goto(`${srv.base}/#/settings`);
const mp = m.locator("[data-import-pill]");
// There the durations are two rows: the first has nothing picked.
const picked = async () => {
  await m.goto(`${srv.base}/#/library`);
  await m.getByRole("button", { name: "More actions for Song 1" }).first().click();
  await m.getByRole("dialog").getByRole("button", { name: "Share", exact: true }).click();
  await m.getByRole("button", { name: "Create Link" }).waitFor();
  await sleep(300);
  return m.evaluate(() => document.activeElement?.value);
};
check(await seen(mp), "the pill shows on a phone");
await mp.tap();
check(await seen(m.getByRole("dialog").getByRole("region", { name: "Now" })), "a tap opens the sheet");
await sleep(500);
await shot(m, "sheet");
await m.goBack();
check(await m.getByRole("dialog").waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false), "Back closes the sheet");
await post("/import-queue/stop");
const hit = await m.getByRole("switch", { name: "Daily Stories" }).evaluate((el) => {
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  return [r.height, document.elementFromPoint(r.left + r.width / 2, r.top - 10) === el, document.documentElement.scrollWidth <= innerWidth];
});
check(hit[0] === 20 && hit[1], "a switch answers a tap 10 px above it, its look unchanged", String(hit));
check(hit[2], "and nothing overflows sideways");
check((await picked()) === "24h", "on a phone too the share dialog starts on the picked duration");

// Stories: every colour at every hue keeps 4.5:1 for the quietest text, at the lightest point of the field
const worst = await p.evaluate(() => {
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const g = c.getContext("2d", { willReadFrequently: true });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lum = ([r, gr, b]) => 0.2126 * lin(r) + 0.7152 * lin(gr) + 0.0722 * lin(b);
  const el = document.createElement("div"), t = document.createElement("span");
  el.className = "story-field"; t.className = "story-rest"; el.append(t); document.body.append(el);
  let low = 99;
  for (let tone = 0; tone <= 8; tone++) for (let h = 0; h < 360; h += 15) {
    el.dataset.tone = tone; el.style.setProperty("--color-primary", `oklch(0.746 0.16 ${h})`);
    for (let k = 1; k <= 8; k++) el.style.removeProperty(`--color-chart-${k}`);
    const first = getComputedStyle(el).backgroundImage.match(/okl\w+\([^)]*\)|rgba?\([^)]*\)|color\([^)]*\)/)[0];
    g.globalCompositeOperation = "copy"; g.fillStyle = first; g.fillRect(0, 0, 1, 1);
    const bg = [...g.getImageData(0, 0, 1, 1).data];
    g.globalCompositeOperation = "source-over"; g.fillStyle = getComputedStyle(t).color; g.fillRect(0, 0, 1, 1);
    low = Math.min(low, (lum([...g.getImageData(0, 0, 1, 1).data]) + 0.05) / (lum(bg) + 0.05));
  }
  el.remove();
  return low;
});
check(worst >= 4.5, "story text keeps 4.5:1 on every colour", worst.toFixed(2));

// An ended link's page
const g = await (await newContext(browser, { viewport: { width: 900, height: 600 } })).newPage();
const res = await g.goto(`${srv.base}/share/nosuchlink/`);
await g.evaluate(() => document.fonts.ready);
check(res.status() === 404 && await g.getByRole("heading", { name: "This link has ended." }).isVisible(), "an ended link says so");
check(await g.evaluate(() => document.fonts.check("700 30px Outfit") && [...document.fonts].every((f) => f.status === "loaded")), "in the app's own fonts");
check((await g.locator("svg").count()) === 1, "with the logo");
await shot(g, "ended");

await browser.close();
fs.rmSync(site, { recursive: true, force: true });
finish(srv.stop);
