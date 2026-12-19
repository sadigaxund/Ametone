// Offline storage in the desktop app on a remote library: Keep Offline on Favorites stores the tracks, and they are still
// there after a restart. <ownerUrl> needs a Favorite and no sign-in.
// Env: AMETONE_PYTHON, PLAYWRIGHT=<index.mjs>, ELECTRON=<binary>.
// Usage: xvfb-run -a node frontend/tests/desktop-offline.mjs <ownerUrl> [dataDir]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { desktopEnv } = await import("./guard-lib.mjs");
const { _electron } = await import(PW);
const OWNER = process.argv[2];
if (!OWNER?.startsWith("http")) { console.error("usage: node desktop-offline.mjs <ownerUrl> [dataDir]"); process.exit(2); }
const DESK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../desktop");
const ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const data = process.argv[3] ?? path.join(os.tmpdir(), "ametone-desktop-offline-data");
fs.rmSync(data, { recursive: true, force: true });

const env = desktopEnv();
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
  await page.getByRole("button", { name: /^Kept offline\. / }).waitFor({ timeout: 90000 });
  ok(true, "Favorites downloaded in the desktop app");
  const files1 = await stored(page);
  ok(files1.some((f) => f.endsWith(".ok")), `stored: ${files1.join(", ")}`);
  await app.close();

  ({ app, page } = await launch());
  const origin2 = new URL(page.url()).origin;
  ok(origin1 === origin2, `same address after a restart (${origin1} / ${origin2})`);
  const files2 = await stored(page);
  ok(files1.every((f) => files2.includes(f)), `stored tracks survive the restart (${files2.filter((f) => f.endsWith(".ok")).length} of ${files1.filter((f) => f.endsWith(".ok")).length}, gone: ${files1.filter((f) => !files2.includes(f)).join(", ") || "none"})`);
  await page.goto(`${origin2}/#/library/favorites`); await page.waitForTimeout(4000);
  const marks = await page.getByRole("button", { name: /offline/i }).evaluateAll((all) => all.map((e) => e.getAttribute("aria-label") ?? e.textContent));
  ok(marks.filter((m) => m.startsWith("Kept offline. ")).length === 1, `still marked kept after the restart (${marks.join(" | ")})`);
} catch (e) {
  ok(false, `error: ${String(e.message ?? e).split("\n")[0]}`);
} finally {
  await app.close().catch(() => {});
}
console.log(failures ? `FAILED (${failures})` : "ALL PASSED");
process.exit(failures ? 1 : 0);
