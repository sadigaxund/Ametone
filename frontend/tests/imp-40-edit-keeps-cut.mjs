// Guard for IMP-40 (docs/spec/import.md): editing a library track opens Import with the track's previous cut restored
// (start and end), and Save Changes without touching the cut leaves the track's cut as it was, in place (no sibling).
// Uploads a track saved with a cut 0:05-0:20 of a 30 s original (and the original), opens #/library/edit/<id>,
// reads the Trim fields, saves, and reads the cut back from the server.
// Starts its own backend on a throwaway library (needs ffmpeg, a built UI: npm run build) and stops it again.
// Usage: node frontend/tests/imp-40-edit-keeps-cut.mjs        Env: PLAYWRIGHT=<path to index.mjs>, AMETONE_PYTHON=<python>
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const be = await startBackend("imp40");
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const START = 5, END = 20; // Import keeps a window of at least 10 s, so the cut must be longer than that
const cutOf = (d) => [d.effects?.start_time ?? d.start_time ?? null, d.effects?.end_time ?? d.end_time ?? null];
try {
  const orig = path.join(os.tmpdir(), "ametone-guard-imp40-original.wav");
  const cutFile = path.join(os.tmpdir(), "ametone-guard-imp40-cut.mp3");
  tone(orig, 30);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", orig, "-ss", String(START), "-t", String(END - START), cutFile]);
  await be.upload({ id: "cutvid", title: "Cut Song", audio: cutFile, original: orig, cut: { start_time: START, end_time: END } });
  const [item] = await be.items();
  const before = cutOf(await be.api("GET", `/library/${item.id}`));
  check(before[0] === START && before[1] === END, `the track was saved with the cut ${START}-${END} (${JSON.stringify(before)})`);

  const ctx = await newContext(browser, { viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${be.base}/#/library/edit/${item.id}`);
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.waitFor({ timeout: 30000 });
  const start = page.getByRole("textbox", { name: "Trim start" }), end = page.getByRole("textbox", { name: "Trim end" });
  await start.waitFor({ timeout: 30000 });
  // The silence check and the duration arrive a moment after the editor opens: the cut must still be the saved one.
  await sleep(4000);
  const shown = [await start.inputValue(), await end.inputValue()];
  check(shown[0] === "00:05" && shown[1] === "00:20", `Import shows the previous cut as ${shown.join(" - ")} (want 00:05 - 00:20)`);

  await save.click();
  await page.getByText(/Changes saved|Saved and rebuilt/).first().waitFor({ timeout: 30000 });
  await sleep(500);
  const after = await be.items();
  check(after.length === 1, `saved in place, no sibling track (${after.length} track)`);
  const cut = cutOf(await be.api("GET", `/library/${item.id}`));
  check(cut[0] === START && cut[1] === END, `the cut is unchanged after Save Changes (${JSON.stringify(cut)})`);
  check(!(await page.getByText("Saved and rebuilt").count()), "an untouched cut and effects do not rebuild the file");
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 3).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
}
finish(() => be.stop());
