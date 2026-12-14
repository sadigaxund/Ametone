// IMP-74: the silence Trim moves only the handles without a cut of their own, in Import and in the editor.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/trim-keeps-cut-check.mjs
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const be = await startBackend("trim");
process.on("uncaughtException", async (e) => { console.error(e); await be.stop(); process.exit(1); });
// 4 s of silence, 2 s very quiet, 48 s of sound, 6 s of silence: Trim finds 0:04 or 0:06, and 0:54.
const full = path.join(be.dir, "full.wav"), cut = path.join(be.dir, "cut.mp3");
const tone = (d, v) => ["-f", "lavfi", "-t", String(d), "-i", v ? `sine=frequency=330,volume=${v}` : "anullsrc=r=44100:cl=mono"];
execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...tone(4), ...tone(2, 0.05), ...tone(48, 4), ...tone(6),
  "-filter_complex", "[0][1][2][3]concat=n=4:v=0:a=1", "-ar", "44100", "-ac", "1", full]);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", full, "-ss", "10", "-t", "20", cut]);
await be.upload({ id: "t1", title: "Whole", audio: full, original: full });
await be.upload({ id: "t2", title: "Cut", audio: cut, original: full, cut: { start_time: 10, end_time: 30 } });
await be.upload({ id: "t3", title: "Half", audio: cut, original: full, cut: { start_time: 10 } });
await be.upload({ id: "t4", title: "Edges", audio: cut, original: full, cut: { start_time: 4, end_time: 54, trim_silence: true, silence_thresh: -50 } });
const id = Object.fromEntries((await be.items()).map((t) => [t.title, t.id]));

const browser = await chromium.launch({ args: ["--mute-audio"] });
const ctx = await newContext(browser, { viewport: { width: 1400, height: 1000 }, serviceWorkers: "block" });
const p = await ctx.newPage();
let open = 0;
const silence = (d) => (r) => { if (r.url().includes("/silence-info")) open += d; };
p.on("request", silence(1)).on("requestfinished", silence(-1)).on("requestfailed", silence(-1));
const val = async () => `${await p.getByRole("textbox", { name: "Trim start" }).inputValue()}-${await p.getByRole("textbox", { name: "Trim end" }).inputValue()}`;
const asks = () => p.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
const trim = async (key, times = 1) => {
  const s = p.getByRole("slider", { name: "Trim", exact: true });
  await s.focus();
  for (let i = 0; i < times; i++) await p.keyboard.press(key);
  for (let quiet = 0; quiet < 6; quiet = open ? 0 : quiet + 1) await sleep(100); // one silence check per step
  await sleep(300);
};
const type = async (name, v) => { const f = p.getByRole("textbox", { name }); await f.fill(v); await f.press("Enter"); await sleep(500); };
const edit = async (title) => {
  await p.goto("about:blank");
  await p.goto(`${be.base}/#/library/edit/${id[title]}`);
  await p.getByRole("textbox", { name: "Trim start" }).waitFor({ timeout: 30000 });
  await sleep(3000);
  await p.getByRole("tab", { name: "Output" }).click();
  await sleep(300);
};

// The editor.
for (const [title, at, other] of [["Cut", "00:10-00:30", "00:10-00:30"], ["Whole", "00:00-01:00", "00:04-00:54"], ["Half", "00:10-01:00", "00:10-00:54"], ["Edges", "00:04-00:54", "00:06-00:54"]]) {
  await edit(title);
  check((await val()) === at && !(await asks()), `${title}: opens at ${at} (${await val()})`);
  const key = title === "Edges" ? "ArrowRight" : "ArrowLeft", back = title === "Edges" ? "ArrowLeft" : "ArrowRight";
  await trim(key, 12);
  check((await val()) === other, `${title}: Trim moved shows ${other} (${await val()})`);
  await trim(back, 12);
  check((await val()) === at, `${title}: Trim back shows ${at} again (${await val()})`);
  check(!(await asks()), `${title}: nothing to save after there and back`);
}
await edit("Cut");
await trim("Home");
check((await val()) === "00:10-00:30", `Cut: Trim off keeps the cut (${await val()})`);

// Import.
await p.goto("about:blank");
await p.goto(`${be.base}/#/import`);
await p.locator("input[type=file]").first().setInputFiles(full);
await p.getByRole("textbox", { name: "Trim start" }).waitFor({ timeout: 30000 });
await sleep(3000);
await p.getByRole("tab", { name: "Output" }).click();
const first = await val();
check(first === "00:06-00:54" || first === "00:04-00:54", `Import: the handles start at the edges of the sound (${first})`);
await type("Trim start", "0:12");
await trim("ArrowLeft", 12);
check((await val()) === "00:12-00:54", `Import: a start set by hand stays (${await val()})`);
await trim("Home");
check((await val()) === "00:12-01:00", `Import: Trim off frees only the other handle (${await val()})`);
await type("Trim start", "0:00");
await trim("ArrowRight", 30);
check(!(await val()).startsWith("00:00"), `Import: moved back to the edge, it follows again (${await val()})`);
await browser.close();
finish(be.stop);
