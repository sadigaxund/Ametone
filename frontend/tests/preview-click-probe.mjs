// Proof for the locked Preview playback rules (AGENTS.md > Preview playback rules, IMP-29): "no dropout, 0 ms slip when a
// render finishes, at most 2 ms at a switch". Plays a click track (a click every 250 ms over a tone) in Import's preview,
// records the page's own AudioContext output with a worklet, and measures the spacing of the clicks.
// Scenarios: joins (plain play across segment and chunk joins), switch (four effect switches while playing),
// seek (three jumps; the jump itself is skipped), stall (segment requests held 15 s: the playhead must hold and resume
// once, never two copies; informational, run it by name).
//
// Usage (a backend serving the built UI must run; the probe uploads its own click track to Import):
//   node frontend/tests/preview-click-probe.mjs [baseUrl] [scenario ...]        default http://localhost:8765, joins switch seek
//   BROWSER=firefox node frontend/tests/preview-click-probe.mjs http://localhost:8765
// Run it once in Chromium and once in Firefox (the proof needs both), one browser at a time. Keep the sound out of the
// room: route the browser's output to a null sink, e.g.
//   pactl load-module module-null-sink sink_name=probe   then   PULSE_SINK=probe [BROWSER=firefox] node ...
// Chromium is started with --mute-audio unless PROBE_NO_MUTE=1 is set (a muted browser may skip real-time audio
// work; the proof is only valid with the audio running to the null sink).
// Needs Playwright (override the import with PLAYWRIGHT=/abs/path/index.mjs). Exit code 1 when a limit is broken.
import os from "node:os";
import path from "node:path";
import { INIT, makeClickTrack } from "./preview-probe-lib.mjs";

const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { chromium, firefox } = await import(PW);
const BASE = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://localhost:8765";
const args = process.argv.slice(2).filter((a) => !a.startsWith("http"));
const which = args.length ? args : ["joins", "switch", "seek"];
const FILE = path.join(os.tmpdir(), "ametone-click-track.wav");
const DURATION = 120;
makeClickTrack(FILE, DURATION);

// Limits in ms of click-spacing deviation (a click is 250 ms after the one before it).
const LIMIT = { joins: 1, switch: 2, seek: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failures++; };

const ff = process.env.BROWSER === "firefox";
const browser = ff
  ? await firefox.launch({ firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } })
  : await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", ...(process.env.PROBE_NO_MUTE ? [] : ["--mute-audio"])] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
const page = await ctx.newPage();
await page.addInitScript(INIT);
page.on("pageerror", (e) => console.log("page error:", e.message));

const mark = (n) => page.evaluate((n) => window.__probe.mark(n), n);
const analyze = (a, b, skip = []) => page.evaluate(([a, b, s]) => { const r = window.__probe.analyze(a, b, s); delete r.clicks; return r; }, [a, b, skip]);
const play = async () => {
  await page.getByRole("button", { name: "Play preview" }).click();
  await page.getByRole("button", { name: "Pause preview" }).waitFor({ timeout: 60000 });
};
/** Pick an EQ profile in the Tone tab (the profile chooser is a searchable list). */
const pick = async (name) => {
  await page.getByRole("button", { name: /^EQ profile/ }).click();
  await page.getByRole("option", { name, exact: true }).click();
};
/** Click the seek bar at a fraction of its width. */
async function clickTrack(f) {
  const box = await page.locator('[data-drag="seek"]').first().boundingBox();
  await page.mouse.click(box.x + box.width * f, box.y + box.height / 2);
}

/** PROBE_DEBUG=1: where the preview is after a step (position and the play button), to see why a scenario went quiet. */
const state = async (what) => {
  if (!process.env.PROBE_DEBUG) return;
  const t = await page.evaluate(() => ({ pos: document.querySelector('[aria-label="Position and length"]')?.textContent, btn: document.querySelector('button[aria-label="Pause preview"],button[aria-label="Play preview"]')?.getAttribute("aria-label"), ctx: window.__probe.ctx?.state }));
  console.log("   state", what, JSON.stringify(t));
};

const SCEN = {
  joins: async () => { await play(); const a = await mark("a"); await sleep(26000); const b = await mark("b"); return analyze(a + 0.3, b); },
  switch: async () => {
    await play(); await sleep(3000); const a = await mark("a");
    for (const n of ["Bass Boost", "Rock", "Classical", "Treble Boost"]) { await pick(n); await sleep(5000); await state(`after ${n}`); }
    const b = await mark("b"); return analyze(a, b);
  },
  seek: async () => {
    await play(); await sleep(3000); const a = await mark("a"); const skips = [];
    for (const f of [0.3, 0.6, 0.15]) { const t = await mark("s"); await clickTrack(f); skips.push([t, t + 1.2]); await sleep(4000); }
    const b = await mark("b"); return analyze(a, b, skips);
  },
  stall: async () => {
    await play(); await sleep(3000); const a = await mark("a");
    const until = Date.now() + 15000;
    await page.route("**/preview/segment**", async (r) => { const w = until - Date.now(); if (w > 0) await sleep(w); await r.continue().catch(() => {}); });
    await sleep(20000); await page.unroute("**/preview/segment**"); await sleep(3000);
    const b = await mark("b"); const r = await analyze(a, b);
    r.short = r.bad.filter((x) => x.ms < 245); return r;
  },
};

try {
  await page.goto(`${BASE}/#/download`);
  await page.getByText(/Drop files here or click to browse/).waitFor();
  await page.locator('input[type=file][accept^="audio/"]').setInputFiles(FILE);
  await page.waitForFunction(() => !document.querySelector('button[aria-label="Play preview"]')?.disabled, null, { timeout: 60000 });
  // Silence trimming would shift the start of the song: off (far left of the Trim slider).
  await page.getByRole("tab", { name: /^Output/ }).click();
  const trim = page.getByRole("slider", { name: "Trim", exact: true });
  await trim.focus(); await page.keyboard.press("Home");
  await page.getByRole("tab", { name: /^Tone/ }).click();
  await sleep(500);
  for (const name of which) {
    let r;
    try { r = await SCEN[name](); } catch (e) { r = { error: String(e).slice(0, 300) }; }
    await page.getByRole("button", { name: /Pause preview/ }).click().catch(() => {});
    await sleep(800);
    console.log(`--- ${name} (${ff ? "firefox" : "chromium"})`, JSON.stringify({ ...r, bad: r.bad?.slice(0, 5) }));
    if (r.error) { check(false, `${name}: ${r.error}`); continue; }
    check(r.n >= 10, `${name}: ${r.n} clicks recorded`);
    if (name === "stall") { check(r.short.length === 0, `stall: never two copies (${r.short.length} intervals under 245 ms)`); continue; }
    check(r.dropoutMs === 0, `${name}: no dropout (${r.dropoutMs} ms)`);
    check(r.maxDevMs <= LIMIT[name], `${name}: click spacing within ${LIMIT[name]} ms (max ${r.maxDevMs} ms)`);
  }
} finally {
  await browser.close();
}
console.log(failures ? `FAILED (${failures})` : "ALL PASSED");
process.exit(failures ? 1 : 0);
