// Crossfade check (PLY-41): with Crossfade on, the last seconds of a track start the next one on the player's second
// element; both fades run on the AudioContext clock (equal power: a² + b² stays 1) and the old element lets go after.
// Off, or the page off screen: no second element, no audio engine (Firefox), the next track starts at the end.
//
//   node frontend/tests/crossfade-check.mjs [baseUrl]                 (default http://localhost:8765)
//   BROWSER=firefox node frontend/tests/crossfade-check.mjs <url>
// Needs a server with a list of 2+ tracks longer than 30 s in Favorites (`--demo` has them). Audio to a null sink, as
// for the click probe: `M=$(pactl load-module module-null-sink sink_name=probe); PULSE_SINK=probe PROBE_NO_MUTE=1 ...`.
// Playwright as in preview-click-probe.mjs (PLAYWRIGHT=/abs/path/index.mjs). Exit code 1 when a check fails.
const PW = process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs";
const { chromium, firefox } = await import(PW);
const BASE = (process.argv[2] ?? "http://localhost:8765").replace(/\/$/, "");
const ff = process.env.BROWSER === "firefox";
const SECONDS = 5;

const browser = ff
  ? await firefox.launch({ firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.blocking_policy": 0 } })
  : await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", ...(process.env.PROBE_NO_MUTE ? [] : ["--mute-audio"])] });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };

async function run(label, { crossfade, hidden = false }) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(([cf, hide]) => {
    localStorage.setItem("ametone.shared", "off");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.crossfade", String(cf));
    if (hide) Object.defineProperty(Document.prototype, "visibilityState", { get: () => "hidden" });
  }, [crossfade, hidden]);
  page.on("pageerror", (e) => console.log("pageerror", e.message, process.env.PROBE_DEBUG ? e.stack : ""));
  await page.goto(`${BASE}/#/library/favorites`);
  await page.waitForSelector("main [role=list] .group\\/row", { timeout: 20000 });
  await page.mouse.click(5, 300); // the first click opens the shared output (browsers need one)
  await page.locator("main [role=list] .group\\/row").nth(0).locator("button").first().click();
  await page.waitForFunction(() => window.ametoneCrossfadeReport().elements.some((e) => !e.paused && e.time > 0.2), null, { timeout: 15000 });
  const title0 = await page.evaluate(() => navigator.mediaSession?.metadata?.title ?? document.title);
  await page.evaluate(() => window.ametoneCrossfadeSeek(9)); // 9 s before the end
  const samples = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 14000) {
    samples.push({ at: Date.now() - t0, ...(await page.evaluate(() => window.ametoneCrossfadeReport())) });
    await page.waitForTimeout(100);
  }
  const both = samples.filter((s) => s.elements.every((e) => !e.paused && e.src));
  const title1 = await page.evaluate(() => navigator.mediaSession?.metadata?.title ?? document.title);
  if (crossfade && !hidden) {
    const span = both.length ? (both[both.length - 1].at - both[0].at) / 1000 : 0;
    check(span > SECONDS - 1.2 && span < SECONDS + 1.2, `${label}: both tracks sound together for ${span.toFixed(1)} s (about ${SECONDS})`);
    const power = both.filter((s) => s.elements.every((e) => e.gain !== null)).map((s) => s.elements.reduce((a, e) => a + e.gain * e.gain, 0));
    const lo = Math.min(...power), hi = Math.max(...power);
    check(power.length > 5 && lo > 0.85 && hi < 1.15, `${label}: equal power through the fade (a² + b² ${lo.toFixed(2)} to ${hi.toFixed(2)})`);
    const end = samples[samples.length - 1].elements;
    check(end.filter((e) => e.src).length === 1 && end.some((e) => !e.paused), `${label}: afterwards one element plays, the other let go`);
    const playing = end.find((e) => !e.paused);
    check(playing && playing.gain > 0.98, `${label}: the new track at full gain (${playing?.gain?.toFixed(2)})`);
  } else {
    check(both.length === 0, `${label}: never two tracks at once (a plain cut)`);
    const stateless = samples.every((s) => s.elements.every((e) => e.state === null));
    if (!crossfade && ff) check(stateless, `${label}: no audio engine in Firefox while Crossfade is off`);
    const end = samples[samples.length - 1].elements;
    check(end.some((e) => !e.paused && e.src), `${label}: the next track plays after the end`);
  }
  check(title0 !== title1, `${label}: moved on to the next track ("${title0}" -> "${title1}")`);
  await page.close();
}

await run(`crossfade ${SECONDS} s`, { crossfade: SECONDS });
await run("crossfade off", { crossfade: 0 });
await run("crossfade on, page off screen", { crossfade: SECONDS, hidden: true });
// A press during the fade ends it: Pause leaves nothing sounding (the old track goes in 60 ms, the new one fades out).
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript((cf) => {
    localStorage.setItem("ametone.shared", "off");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.crossfade", String(cf));
  }, SECONDS);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/#/library/favorites`);
  await page.waitForSelector("main [role=list] .group\\/row", { timeout: 20000 });
  await page.mouse.click(5, 300);
  await page.locator("main [role=list] .group\\/row").nth(0).locator("button").first().click();
  await page.waitForFunction(() => window.ametoneCrossfadeReport().elements.some((e) => !e.paused && e.time > 0.2), null, { timeout: 15000 });
  await page.evaluate((left) => window.ametoneCrossfadeSeek(left), SECONDS + 2);
  await page.waitForFunction(() => window.ametoneCrossfadeReport().elements.every((e) => !e.paused && e.src), null, { timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Pause", exact: true }).first().click();
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => window.ametoneCrossfadeReport());
  check(r.elements.every((e) => e.paused) && !r.fading, "pause during the fade: nothing sounds after it, the fade is over");
  check(errors.length === 0, `pause during the fade: no page errors${errors.length ? ` (${errors[0]})` : ""}`);
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
