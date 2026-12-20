// Makes the README's pictures (docs/screenshots) from the demo library, in the look a new user sees.
// Usage: AMETONE_PYTHON=<python with Pillow> node frontend/tests/readme-pictures.mjs [folder] [name,name]
//   (a fresh `npm run build`; a graphics chip, or the glass is not blurred; the internet for import-search)
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, REPO, sleep } from "./guard-lib.mjs";

const OUT = path.resolve(process.argv[2] ?? path.join(REPO, "docs/screenshots"));
const ONLY = process.argv[3]?.split(",");
const PYTHON = process.env.AMETONE_PYTHON || "python3";
const PORT = 8794, BASE = `http://127.0.0.1:${PORT}`;
const CACHE = path.join(os.tmpdir(), "ametone-readme"); // kept: its audio and the plugin are made once
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-pictures-"));
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });

const env = { ...process.env, AMETONE_NO_PLUGIN_UPDATE: "1", LIBRARY_WRITE_DELAY: "0" };
for (const k of ["SAVE_DIRECTORY", "REMOTE_URLS", "AMETONE_PLUGINS"]) delete env[k];
const log = fs.openSync(path.join(CACHE, "server.log"), "w");
const server = spawn(PYTHON, [path.join(REPO, "backend/main.py"), "--demo", "--cache-dir", CACHE, "--host", "127.0.0.1", "--port", String(PORT)], { env, stdio: ["ignore", log, log] });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { server.kill("SIGTERM"); process.exit(1); });
const api = async (method, url, body) => {
  const r = await fetch(BASE + url, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
  return r.json();
};
for (let i = 0; i < 900 && !(await api("GET", "/config").catch(() => null)); i++) await sleep(500);

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", "--autoplay-policy=no-user-gesture-required"] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
async function open(at, size, wait = 1800) {
  const ctx = await newContext(browser, { serviceWorkers: "block", locale: "en-GB", ...size });
  await ctx.addInitScript(() => localStorage.setItem("ametone.shared", "off"));
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  await p.goto(BASE + at);
  await sleep(wait);
  return p;
}
const desk = (width, height, deviceScaleFactor = 2) => ({ viewport: { width, height }, deviceScaleFactor });
const row = (p, title) => p.locator("main [role=list] [data-row-main]").filter({ hasText: title }).first();
const shot = (p, name, clip) => p.screenshot({ path: path.join(tmp, `${name}.png`), clip });
/** The place of a card, with `pad` around it. */
const box = async (loc, pad = 12) => { const b = await loc.boundingBox(); return { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + 2 * pad, height: b.height + 2 * pad }; };
const card = (p, title) => p.locator("main .bg-surface").filter({ has: p.getByRole("heading", { name: title, exact: true }) }).last();

/** Import with one of the demo's files in the editor. */
async function imported(size) {
  const p = await open("/#/import", size, 1200);
  await p.locator("input[type=file]").first().setInputFiles(path.join(CACHE, "demo/library/Hollow Pines - Pine Smoke.mp3"));
  await p.getByRole("slider", { name: "Start time" }).waitFor();
  await sleep(3500);
  return p;
}

/** Pictures become WebP `width` pixels wide; several side by side with a gap. */
function save(name, width, files = [name]) {
  execFileSync(PYTHON, ["-c", `
import sys
from PIL import Image
out, width, *files = sys.argv[1:]
ims = [Image.open(f).convert("RGB") for f in files]
h, gap = min(i.height for i in ims), 24 if len(ims) > 1 else 0
ims = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
o = Image.new("RGBA", (sum(i.width for i in ims) + gap * (len(ims) - 1), h), (0, 0, 0, 0))
x = 0
for i in ims:
    o.paste(i, (x, 0)); x += i.width + gap
w = int(width)
o.resize((w, round(h * w / o.width)), Image.LANCZOS).save(out, quality=88, method=6)
`, path.join(OUT, `${name}.webp`), String(width), ...files.map((f) => path.join(tmp, `${f}.png`))]);
}

const PICTURES = {
  /** Six seconds of the Library with a track playing, 15 pictures a second. */
  async hero() {
    const p = await open("/#/library/all", desk(1280, 800, 1)), dir = path.join(tmp, "hero");
    await row(p, "Lighthouse Keeper").click();
    await p.mouse.move(1270, 790);
    await sleep(6000);
    fs.mkdirSync(dir);
    const cdp = await p.context().newCDPSession(p), frames = [];
    cdp.on("Page.screencastFrame", (e) => {
      frames.push([e.metadata.timestamp, Buffer.from(e.data, "base64")]);
      cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => undefined); // the page may be closed by now
    });
    await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 2 });
    await sleep(6600);
    await cdp.send("Page.stopScreencast");
    for (let i = 0; i < 90; i++) {
      const at = frames[0][0] + i / 15, f = frames.findLast((x) => x[0] <= at + 0.001);
      fs.writeFileSync(path.join(dir, `${String(i).padStart(3, "0")}.png`), f[1]);
    }
    execFileSync(PYTHON, ["-c", `
import glob, sys
from PIL import Image
f = [Image.open(x).convert("RGB") for x in sorted(glob.glob(sys.argv[1] + "/*.png"))]
f[0].save(sys.argv[2], save_all=True, append_images=f[1:], duration=[67, 67, 66] * 30, loop=0, quality=72, method=4)
`, dir, path.join(OUT, "hero.webp")]);
  },
  async "import-search"() {
    // The Internet Archive plugin comes with Ametone and installs itself at the first start.
    for (let i = 0; i < 120 && !(await api("GET", "/config")).sources?.length; i++) await sleep(1000);
    const p = await open("/#/import", desk(1000, 900));
    const field = p.getByRole("textbox").first();
    await field.fill("jazz piano");
    await field.press("Enter");
    await p.locator("main img").nth(5).waitFor({ timeout: 45000 });
    await sleep(5000);
    const b = await box(p.locator("main .bg-surface").filter({ has: field }).first());
    await shot(p, "import-search", { ...b, height: Math.min(b.height, 880 - b.y) });
    save("import-search", 1000);
  },
  async "tag-it"() {
    const p = await imported(desk(1280, 1100));
    await shot(p, "tag-it", await box(card(p, "Metadata")));
    save("tag-it", 800);
  },
  async "shape-sound"() {
    const p = await imported(desk(560, 1600));
    await p.getByRole("button", { name: "Slowed + Reverb" }).click();
    await p.mouse.move(2, 2);
    await sleep(2500);
    const a = await box(card(p, "Audio Effects"), 8), top = await p.getByRole("slider", { name: "Start time" }).boundingBox();
    await shot(p, "shape-sound", { x: a.x, y: top.y - 20, width: a.width, height: a.y + a.height - top.y + 20 });
    save("shape-sound", 840);
  },
  async "play-everywhere"() {
    const p = await open("/#/library/all", PHONE);
    await row(p, "Long Exposure").tap();
    await sleep(5000);
    await shot(p, "phone-list");
    await p.locator("[data-pane=island]").tap();
    await sleep(1500);
    await shot(p, "phone-player");
    save("play-everywhere", 900, ["phone-list", "phone-player"]);
  },
  async stats() {
    const p = await open("/#/stats", desk(1200, 877), 3000);
    const b = await p.locator("[data-page=stats]").boundingBox();
    await shot(p, "stats", { x: b.x - 10, y: 72, width: b.width + 20, height: 800 });
    save("stats", 1200);
  },
  async share() {
    for (const s of (await api("GET", "/shares")).items ?? []) await api("DELETE", `/shares/${s.token}`);
    const ids = (await api("GET", "/library")).items.filter((x) => x.favorite).map((x) => x.track_id);
    const s = await api("POST", "/shares", { kind: "favorites", track_ids: ids, title: "Late Night Favorites", duration: "7d" });
    const p = await open(`/share/${s.token ?? s.share?.token}/`, PHONE, 3000);
    await shot(p, "share");
    save("share", 420);
  },
};

let failed = 0;
for (const [name, make] of Object.entries(PICTURES)) {
  if (ONLY && !ONLY.includes(name)) continue;
  try {
    await make();
    console.log(`made  ${name}.webp  ${Math.round(fs.statSync(path.join(OUT, `${name}.webp`)).size / 1024)} KB`);
  } catch (e) {
    failed++;
    console.log(`FAILED  ${name}: ${String(e.message).split("\n").slice(0, 3).join(" ")}`);
  }
  for (const c of browser.contexts()) await c.close();
}
await browser.close();
server.kill("SIGTERM");
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
