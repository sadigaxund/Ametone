// Guard for LIB-63 in the desktop app: started while the drive with its music folder is not connected, the window says
// so and offers another folder, makes nothing in its place, and opens the library by itself once the folder is there.
// Needs Electron in desktop/node_modules (or ELECTRON=<binary>), ffmpeg, a built UI, a display.
// Usage: xvfb-run -a node frontend/tests/desktop-folder-away-check.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { desktopEnv, loadPlaywright, REPO, reporter, sleep, tone } from "./guard-lib.mjs";

const { _electron } = await loadPlaywright();
const { check, finish } = reporter();
const DESK = path.join(REPO, "desktop");
const ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-deskaway-"));
const data = path.join(dir, "data"), lib = path.join(dir, "music"), side = path.join(dir, "unplugged");
fs.mkdirSync(data); fs.mkdirSync(lib);
fs.writeFileSync(path.join(data, "desktop.json"), JSON.stringify({ libraryDir: lib }));
tone(path.join(lib, "Neon Rain.mp3"), 3);
const env = desktopEnv();
let app;
async function open() {
  app = await _electron.launch({ executablePath: ELECTRON, args: [DESK, `--user-data-dir=${data}`, "--mute-audio"], env });
  // Every start must show its window: until 2026-12-14 one opened right after another closed sometimes never did.
  const page = await app.firstWindow({ timeout: 20000 });
  page.setDefaultTimeout(25000);
  await page.waitForLoadState("domcontentloaded");
  return page;
}
try {
  let page = await open();
  const found = await page.evaluate(() => fetch("/library/discover?recursive=true", { method: "POST" }).then((r) => r.json()));
  check(found.discovered === 1, "a library in a folder on this computer");
  await app.close();
  await sleep(1500);
  fs.renameSync(lib, side);
  fs.mkdirSync(lib);
  page = await open();
  await page.getByText("The music folder can't be reached.", { exact: true }).waitFor();
  check(true, "started without the folder: the window opens and says so");
  check(await page.getByRole("button", { name: "Try Again" }).isVisible() && await page.getByRole("button", { name: "Choose Another Folder" }).isVisible(), "with Try Again and Choose Another Folder");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  check(fs.readdirSync(lib).length === 0, "nothing is made in its place");
  fs.rmdirSync(lib);
  fs.renameSync(side, lib);
  for (let i = 0; i < 100 && (await page.evaluate(() => fetch("/library").then((r) => r.json()).then((d) => d.items?.length ?? 0, () => 0))) !== 1; i++) await sleep(300);
  await page.getByText("The music folder can't be reached.", { exact: true }).waitFor({ state: "detached" });
  check((await page.evaluate(() => fetch("/library").then((r) => r.json()))).items.length === 1, "it opens by itself when the folder is there");
} catch (e) {
  check(false, String(e).slice(0, 600));
  try { const w = app.windows(); console.error(w.length, w.map((x) => x.url()), (await w[0].locator("body").innerText()).slice(0, 400)); } catch (x) { console.error(String(x).slice(0, 200)); }
  for (const f of ["backend-start.log", "backend.log"]) try { console.error(f, fs.readFileSync(path.join(data, f), "utf8").slice(-900)); } catch { /* none */ }
} finally {
  await app?.close().catch(() => {});
  fs.rmSync(dir, { recursive: true, force: true });
}
finish();
