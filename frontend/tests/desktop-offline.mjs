// Guard for offline storage in the desktop app (AGENTS.md > Serving > Offline audio): in the desktop app on a remote
// library, "Keep Offline" on Favorites stores the tracks in the page's storage (OPFS), they are still there after the
// app is closed and started again (same address: desktop.json keeps the port), and still marked as kept.
//
// Usage: node frontend/tests/desktop-offline.mjs <ownerUrl> [dataDir]
//   <ownerUrl>  a running Ametone server with at least one Favorite (e.g. http://127.0.0.1:8785); it must be reachable
//               without sign-in. The app is pointed at it through PUT /remote/servers.
//   [dataDir]   Electron's user-data folder (default: a fresh folder in the OS temp dir, removed first).
// Env: AMETONE_PYTHON  the Python (with the backend's packages) the app starts its backend with (default python3)
//      PLAYWRIGHT      path to Playwright's index.mjs (_electron needs Playwright)
//      ELECTRON        the electron binary (default <repo>/desktop/node_modules/electron/dist/electron)
// Needs a display: on a headless machine run it under xvfb-run. Audio is muted (--mute-audio).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { _electron } = await import(PW);
const OWNER = process.argv[2];
if (!OWNER?.startsWith("http")) { console.error("usage: node desktop-offline.mjs <ownerUrl> [dataDir]"); process.exit(2); }
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../desktop");
const ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const data = process.argv[3] ?? path.join(os.tmpdir(), "ametone-desktop-offline-data");
fs.rmSync(data, { recursive: true, force: true });

const env = { ...process.env, ELECTRON_OZONE_PLATFORM_HINT: "x11", AMETONE_NO_DEFAULT_PLUGINS: "1" };
delete env.WAYLAND_DISPLAY; delete env.SAVE_DIRECTORY; delete env.REMOTE_URLS;
let failures = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"}  ${m}`); if (!c) failures++; };

const launch = async () => {
  const app = await _electron.launch({ executablePath: ELECTRON, args: [DESK, `--user-data-dir=${data}`, "--mute-audio"], env });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(3000);
  return { app, page };
};
const stored = (page) => page.evaluate(async () => {
  const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("tracks");
  const n = []; for await (const [k] of d.entries()) n.push(k); return n.sort();
});

let { app, page } = await launch();
try {
  const origin1 = new URL(page.url()).origin;
  await page.evaluate(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
  const put = await page.evaluate((url) => fetch("/remote/servers", {
    method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ servers: [{ url, headers: [] }] }),
  }).then((r) => r.status), OWNER);
  ok(put === 200, `server address saved (${put})`);
  await new Promise((r) => setTimeout(r, 6000));
  page = app.windows().at(-1);
  await page.goto(`${origin1}/#/library/favorites`); await page.reload(); await page.waitForTimeout(4000);

  const keep = page.getByRole("button", { name: /^Keep offline$/i });
  ok(await keep.count() === 1, "Keep Offline offered in the desktop app");
  await keep.click();
  await page.getByRole("button", { name: /^Kept offline/i }).waitFor({ timeout: 90000 });
  ok(true, "Favorites downloaded in the desktop app");
  const files1 = await stored(page);
  ok(files1.some((f) => f.endsWith(".ok")), `stored: ${files1.join(", ")}`);
  await app.close();

  ({ app, page } = await launch());
  const origin2 = new URL(page.url()).origin;
  ok(origin1 === origin2, `same address after a restart (${origin1} / ${origin2})`);
  const files2 = await stored(page);
  ok(files1.every((f) => files2.includes(f)), `stored tracks survive the restart (${files2.join(", ")})`);
  await page.goto(`${origin2}/#/library/favorites`); await page.waitForTimeout(4000);
  ok(await page.getByRole("button", { name: /^Kept offline/i }).count() === 1, "still marked kept after the restart");
} catch (e) {
  ok(false, `error: ${String(e.message ?? e).split("\n")[0]}`);
} finally {
  await app.close().catch(() => {});
}
console.log(failures ? `FAILED (${failures})` : "ALL PASSED");
process.exit(failures ? 1 : 0);
