// Guard for NAV-6 in the desktop app: closing the window with changes in the open editor asks first ("Stay" keeps the
// window and the changes, "Leave" closes), and without changes it closes at once.
// Needs Electron in desktop/node_modules (or ELECTRON=<binary>), ffmpeg, a built UI, a display.
// Usage: xvfb-run -a node frontend/tests/desktop-unsaved-check.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, REPO, reporter, sleep, tone } from "./guard-lib.mjs";

const { _electron } = await loadPlaywright();
const { check, finish } = reporter();
const DESK = path.join(REPO, "desktop");
const ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-unsaved-"));
const lib = path.join(dir, "music"), data = path.join(dir, "data");
fs.mkdirSync(lib); fs.mkdirSync(data);
fs.writeFileSync(path.join(data, "desktop.json"), JSON.stringify({ libraryDir: lib }));
const env = { ...process.env, ELECTRON_OZONE_PLATFORM_HINT: "x11", AMETONE_NO_DEFAULT_PLUGINS: "1" };
delete env.WAYLAND_DISPLAY; delete env.SAVE_DIRECTORY; delete env.REMOTE_URLS;

async function open() {
  const app = await _electron.launch({ executablePath: ELECTRON, args: [DESK, `--user-data-dir=${data}`, "--mute-audio"], env });
  const page = await app.firstWindow();
  page.on("dialog", () => {}); // leave the question to the app's own window
  await page.waitForLoadState("domcontentloaded");
  await sleep(3000);
  // The system's question cannot be pressed here: it is answered by number and counted.
  await app.evaluate(({ dialog }) => { globalThis.asked = 0; globalThis.answer = 1; dialog.showMessageBoxSync = () => { globalThis.asked++; return globalThis.answer; }; });
  return { app, page };
}
const closeWindow = (app) => app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close(); });
const ended = (app) => new Promise((r) => { app.on("close", () => r(true)); setTimeout(() => r(false), 12000); });

let app, page;
try {
  ({ app, page } = await open());
  const f = path.join(dir, "a.mp3");
  tone(f, 15);
  const id = await page.evaluate(async (b64) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    const form = new FormData();
    form.set("meta", JSON.stringify({ video_id: "deskvid", filename_base: "Desk Song - Tester", effects: {}, meta: { title: "Desk Song", artist: "Tester" } }));
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    form.set("audio", new Blob([bytes]), "a.mp3"); form.set("original", new Blob([bytes]), "a.mp3");
    const r = await fetch("/library/upload", { method: "POST", body: form });
    if (!r.ok) throw new Error(await r.text());
    return (await (await fetch("/library")).json()).items[0].id;
  }, fs.readFileSync(f).toString("base64"));
  await page.evaluate((i) => { location.hash = `#/library/edit/${i}`; }, id);
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await title.waitFor({ timeout: 20000 });
  await sleep(2500);
  await title.fill("Desk Song Typed");
  await closeWindow(app);
  await sleep(1500);
  check((await app.evaluate(() => globalThis.asked)) === 1, "closing with changes asks once");
  check((await title.inputValue()) === "Desk Song Typed", "Stay keeps the window and what was typed");
  await app.evaluate(() => { globalThis.answer = 0; });
  let gone = ended(app);
  await closeWindow(app).catch(() => {});
  check(await gone, "Leave closes the app");

  ({ app, page } = await open());
  await page.evaluate((i) => { location.hash = `#/library/edit/${i}`; }, id);
  await page.getByRole("textbox", { name: "Title", exact: true }).waitFor({ timeout: 20000 });
  await sleep(2500);
  gone = ended(app);
  await closeWindow(app).catch(() => {});
  check(await gone, "without changes the window closes at once");
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")}`);
  app?.process().kill();
}
finish(() => fs.rmSync(dir, { recursive: true, force: true }));
