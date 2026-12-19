// DSK-24: an audio file opened with the desktop app plays in the full player and nothing is kept; a second start hands its
// file to the running window; a file of the library plays as its track; Import takes the file in.
// Needs Electron (desktop/node_modules or ELECTRON=<binary>), ffmpeg and a built UI.
// Usage: xvfb-run -a node frontend/tests/desktop-open-file-check.mjs
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { desktopEnv, loadPlaywright, REPO, reporter, sleep, tone } from "./guard-lib.mjs";

const { _electron } = await loadPlaywright();
const { check, finish } = reporter();
const DESK = path.join(REPO, "desktop"), ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-openfile-"));
const lib = path.join(dir, "music"), out = path.join(dir, "else where"), env = desktopEnv();
fs.mkdirSync(lib); fs.mkdirSync(out);
const tagged = path.join(out, "Näme & one.mp3"), plain = path.join(out, "Some Band - Live.flac"), own = path.join(lib, "Mine.mp3"), text = path.join(out, "note.txt");
tone(path.join(dir, "t.mp3"), 60, 300);
const jpg = path.join(dir, "c.jpg"), ff = (...a) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...a]);
ff("-f", "lavfi", "-i", "color=red:s=64x64", "-frames:v", "1", jpg);
ff("-i", path.join(dir, "t.mp3"), "-i", jpg, "-map", "0", "-map", "1", "-c", "copy", "-disposition:v", "attached_pic", "-metadata", "title=Tagged Title", "-metadata", "artist=Tagged Artist", tagged);
tone(plain, 60, 400); tone(own, 60, 500); fs.writeFileSync(text, "x");

const args = (data, ...files) => [DESK, `--user-data-dir=${data}`, "--mute-audio", "--autoplay-policy=no-user-gesture-required", ...files];
async function start(data, ...files) {
  const app = await _electron.launch({ executablePath: ELECTRON, args: args(data, ...files), env });
  const page = await app.firstWindow();
  page.setDefaultTimeout(1500); // `until` asks again
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
}
const until = async (fn, ms = 12000) => { for (let t = 0; t < ms; t += 250) { if (await fn().catch(() => false)) return true; await sleep(250); } return false; };
// Read in the page at once: clicks and waits by role are slow on a virtual screen that draws in software.
const player = (page) => page.evaluate(() => { const d = [...document.querySelectorAll("[role=dialog]")].at(-1); return { text: d?.innerText ?? "", at: Number(d?.querySelector("[role=slider][aria-label=Seek]")?.getAttribute("aria-valuenow") ?? -1), buttons: [...(d?.querySelectorAll("button") ?? [])].map((b) => b.getAttribute("aria-label")), cover: [...(d?.querySelectorAll("img") ?? [])].some((i) => i.src.startsWith("data:image") && i.naturalWidth > 0) }; });
const press = (page, label) => page.evaluate((l) => [...document.querySelectorAll("[role=dialog] button")].find((b) => b.getAttribute("aria-label") === l).click(), label);
const shows = (page, t) => until(async () => (await player(page)).text.includes(t));
const sounds = async (page) => until(async () => { const a = (await player(page)).at; await sleep(1300); const b = await player(page); return b.at > a && b.buttons.includes("Pause"); });

const data = path.join(dir, "data");
fs.mkdirSync(data);
fs.writeFileSync(path.join(data, "desktop.json"), JSON.stringify({ libraryDir: lib }));
let { app, page } = await start(data, tagged);
try {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  check(await shows(page, "Tagged Title") && (await player(page)).text.includes("Tagged Artist"), "started with a file: the full player shows its title and artist");
  check(await sounds(page), "and plays it");
  check(await until(async () => (await player(page)).cover), "with its picture");

  const second = async (file) => { const c = spawn(ELECTRON, args(data, file), { env, stdio: "ignore" }); return new Promise((r) => { const t = setTimeout(() => { c.kill("SIGKILL"); r(false); }, 15000); c.once("exit", () => { clearTimeout(t); r(true); }); }); };
  check(await second(pathToFileURL(plain).href), "a second start ends by itself");
  check(await shows(page, "Some Band - Live") && await sounds(page), "and its file plays in the window that was open");
  await second(text);
  await sleep(800);
  check(await shows(page, "Some Band - Live"), "a file that is no audio changes nothing");
  const items = () => page.evaluate(async () => (await (await fetch("/library")).json()).items.length);
  check((await items()) === 0 && (await page.evaluate(() => localStorage.getItem("ametone_resume.list"))) === null, "nothing is kept");

  await press(page, "Import");
  check(await until(async () => (await page.getByRole("textbox", { name: "Title", exact: true }).inputValue()).includes("Live"), 20000), "Import opens it in the editor");
  check(fs.existsSync(plain), "the file stays where it is");
  check(!errors.length, `no error in the page ${errors.slice(0, 2).join(" ")}`);

  await page.evaluate(async () => { await fetch("/library/discover", { method: "POST" }); });
  if ((await items()) === 1) {
    await second(own);
    check(await until(async () => (await player(page)).buttons.some((b) => /Favorite|Review/.test(b ?? "")) || (await player(page)).text.includes("Mine")), "a file of the library opens the player");
    check(!(await player(page)).buttons.includes("Import"), "as its track, without Import");
  } else check(false, `the library took its file (${await items()})`);
  const route = await page.evaluate(async (p) => (await fetch("/opened-file", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: p }) })).status, text);
  check(route === 404, "the server describes audio files only");
} catch (e) { check(false, String(e).split("\n")[0]); } finally { if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT }).catch(() => {}); await app.close().catch(() => {}); }

// Without a library yet.
const bare = path.join(dir, "bare");
fs.mkdirSync(bare);
({ app, page } = await start(bare, tagged));
try {
  check(await until(async () => (await page.locator("body").innerText()).includes("Tagged Title")), "no library chosen yet: the file still opens");
} finally { await app.close().catch(() => {}); }
finish(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }));
