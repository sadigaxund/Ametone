// IMP-89, IMP-90: a link typed with This Phone picked goes to its source; a link shared to the app opens in Import, and
// work not saved there is asked about first. The app's page on a phone's screen, with stand-ins for Android's plugins.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; AMETONE_PYTHON=<python> node frontend/tests/shared-link-check.mjs <dir> [folder for pictures]
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend } from "./guard-lib.mjs";

const dir = process.argv[2], shots = process.argv[3];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node shared-link-check.mjs <app build>"); process.exit(2); }
const plugins = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-plugin-"));
for (const [n, name, host] of [["one", "First", "one.test"], ["two", "Second", "two.test"]]) {
  const info = path.join(plugins, `ametone_${n}-1.0.dist-info`);
  fs.mkdirSync(info);
  fs.writeFileSync(path.join(info, "METADATA"), `Metadata-Version: 2.1\nName: ametone-${n}\nVersion: 1.0\n`);
  fs.writeFileSync(path.join(info, "entry_points.txt"), `[ametone.sources]\n${n} = ametone_${n}:Source\n`);
  fs.writeFileSync(path.join(plugins, `ametone_${n}.py`), `
class Source:
    api, id, name, hint = 1, "${n}", "${name}", "Link or search terms"
    def item_id(self, url):
        return "${n}-" + url.split("/track/")[1].split("?")[0] if "${host}/track/" in url else None
    def is_list(self, url):
        return True if "${host}/list/" in url else False if "${host}/track/" in url else None
    def items(self, url):
        return [{"id": f"${n}-{i}", "url": f"https://${host}/track/{i}", "title": f"Song {i}", "author": "Someone", "duration": 60} for i in (1, 2)] if "${host}/list/" in url else None
    def info(self, url):
        n = url.split("/track/")[1].split("?")[0]
        if n == "broken":
            raise ValueError("no such track")
        return {"title": "Song " + n, "author": "Someone", "duration": 60}
    def search(self, q, limit):
        return []
    def fetch(self, url, dest_dir, item_id, progress):
        raise RuntimeError("not in this check")
`);
}
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const site = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split("?")[0]), f = path.join(dir, p === "/" ? "index.html" : p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const page = `http://localhost:${site.address().port}`;
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("shared-link", { PYTHONPATH: plugins });
const browser = await chromium.launch({ args: ["--mute-audio"] });
const stop = async () => { await browser.close(); site.close(); await srv.stop(); };
process.on("uncaughtException", async (e) => { console.error(e); await stop(); process.exit(1); });

/** The app, on a server or alone, started by a share when `text` is given. */
async function open(server, text = null) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await ctx.addInitScript(({ base, text }) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.setupAsked", "1");
    localStorage.setItem("ametone.shared", "off");
    if (base) localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", mediaKey: "", addresses: [base] }));
    window.__asked = [];
    globalThis.Capacitor = { convertFileSrc: (u) => u, isNativePlatform: () => true, Plugins: {
      AmetoneLibrary: {
        audioAccess: async () => ({ state: "granted" }), access: async () => ({ read: true, write: true }), scan: async () => ({ files: [] }), forget: async () => {},
        listAudio: async ({ query }) => { window.__asked.push(query); return { files: [] }; },
      },
      AmetoneLinks: { pending: async () => { const t = text; text = null; return { url: null, text: t, file: null }; } },
    } };
  }, { base: server ? srv.base : "", text });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(String(e)));
  await p.goto(`${page}/#/library`);
  await p.locator("header").first().waitFor();
  await sleep(800);
  return p;
}
const seen = (l, timeout = 8000) => l.first().waitFor({ timeout }).then(() => true, () => false);
const title = (p) => p.getByLabel("Title", { exact: true }).first();
const titled = async (p, t) => { for (let i = 0; i < 40; i++) { if (await title(p).inputValue({ timeout: 200 }).catch(() => "") === t) return true; await sleep(200); } return false; };
const picked = (p) => p.locator('[aria-label="Source"] label:has(input:checked)').first().textContent();
const share = (p, t) => p.evaluate((x) => window.ametoneOpenText(x), t);
const hash = (p) => p.evaluate(() => location.hash);
const phoneField = (p) => p.getByRole("textbox", { name: "Search this phone" });
const fresh = async (p) => { await p.getByRole("button", { name: "New", exact: true }).click(); await p.locator('[aria-label="Source"]').first().waitFor(); };

await Promise.all([
  (async () => {
    const p = await open(true);
    await p.evaluate(() => (location.hash = "#/import"));
    await phoneField(p).waitFor();
    check((await picked(p)) === "This Phone", "Import opens with This Phone picked");
    if (shots) await p.screenshot({ path: path.join(shots, "shared-link-import.png") });
    await phoneField(p).fill("some words");
    await phoneField(p).press("Enter");
    check(await seen(p.getByText("No music found")) && (await p.evaluate(() => window.__asked.join())) === "some words", "words search the phone");
    await phoneField(p).fill("https://two.test/track/7");
    await phoneField(p).press("Enter");
    check(await titled(p, "Song 7"), "a link typed there opens in the editor");
    check((await p.evaluate(() => window.__asked.length)) === 1, "and is no search of the phone");
    await fresh(p);
    check((await picked(p)) === "Second", `the picker is on the link's source (${await picked(p)})`);
    const field = p.getByRole("textbox", { name: "Link or search terms" });
    await field.fill("https://one.test/track/broken");
    await field.press("Enter");
    check(await seen(p.getByText("Could not open this link")) && (await field.inputValue()) === "https://one.test/track/broken", "a broken link says so and stays in the field");
    check((await picked(p)) === "First", "with its own source picked");
    await share(p, "Have a listen: https://two.test/list/5. Bye");
    check(await seen(p.getByText("Song 2", { exact: true })), "a shared link to several lists its tracks");
    await p.evaluate(() => (location.hash = "#/library"));
    await sleep(500);
    await share(p, "Song - Someone https://two.test/track/8?si=abc");
    check(await titled(p, "Song 8") && (await hash(p)) === "#/import", "a link shared while the app runs opens in Import, nothing asked");
    await title(p).fill("Mine");
    await p.evaluate(() => (location.hash = "#/library"));
    await sleep(400);
    await share(p, "https://one.test/track/9");
    const ask = p.getByRole("alertdialog").or(p.getByRole("dialog"));
    check(await seen(ask.getByText("Discard your changes?")), "with a song open there it asks first");
    if (shots) { await sleep(400); await p.screenshot({ path: path.join(shots, "shared-link-ask.png") }); }
    await ask.getByRole("button", { name: "Keep Editing" }).click();
    await sleep(500);
    check((await hash(p)) === "#/library", "Keep Editing leaves everything where it was");
    await p.evaluate(() => (location.hash = "#/import"));
    check(await titled(p, "Mine"), "also what was typed");
    await share(p, "https://one.test/track/9");
    await ask.getByRole("button", { name: "Discard Changes" }).click();
    check(await titled(p, "Song 9"), "Discard Changes opens the new link");
    await fresh(p);
    await share(p, "no link at all");
    check(await seen(p.getByText("There is no link in what was shared")), "text without a link says so");
    await p.evaluate(() => (location.hash = "#/library"));
    await share(p, "ametone://import");
    await sleep(300);
    check((await hash(p)) === "#/import", "the icon's shortcut opens Import");
    check(!p.errors.length, `no page errors ${p.errors.join()}`);
  })(),
  (async () => {
    const p = await open(true, "https://two.test/track/3");
    check(await titled(p, "Song 3") && (await hash(p)) === "#/import", "the app started by a share opens it");
    check(!p.errors.length, `no page errors ${p.errors.join()}`);
  })(),
  (async () => {
    const p = await open(false, "https://two.test/track/3");
    check(await seen(p.getByText("Links need a server with a source plugin")), "without a server the app says what a link needs");
    check(await seen(phoneField(p)), "and shows Import");
    await phoneField(p).fill("https://two.test/track/3");
    await phoneField(p).press("Enter");
    await sleep(500);
    check((await phoneField(p).inputValue()) === "https://two.test/track/3" && (await p.evaluate(() => window.__asked.length)) === 0, "a link typed there stays and searches nothing");
    check(!p.errors.length, `no page errors ${p.errors.join()}`);
  })(),
]);
finish(stop);
