// STY-30: a session in the computer's media entry (what GNOME shows): its lines in a round, a silent break, paused and with
// None, and its Pause. Own backend, Chromium with a window and a message bus of its own.
// Usage: AMETONE_PYTHON=<python> dbus-run-session -- xvfb-run -a node frontend/tests/study-entry-check.mjs   (needs playerctl)
import { execFile } from "node:child_process";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const ctl = (...a) => new Promise((r) => execFile("playerctl", ["-a", ...a], { timeout: 4000 }, (e, out) => r((out || "").trim())));
const entry = () => ctl("metadata", "--format", "{{status}}|{{title}}|{{artist}}");
const srv = await startBackend("study-entry");
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const browser = await chromium.launch({ headless: false, args: ["--autoplay-policy=no-user-gesture-required"] });
const p = await (await newContext(browser, { viewport: { width: 1280, height: 860 }, serviceWorkers: "block" })).newPage();
p.setDefaultTimeout(9000);
await p.addInitScript(() => { const now = Date.now; window.AHEAD = 0; Date.now = () => now() + window.AHEAD; });
await p.goto(`${srv.base}/#/study`);
const see = async (re, what) => {
  let got = "";
  for (let i = 0; i < 24; i++) { got = await entry(); if (re.test(got)) break; await sleep(250); }
  check(re.test(got), `${what}: ${got || "no entry"}`);
};
const ahead = (min) => p.evaluate((m) => void (window.AHEAD += m * 60_000), min);
await sleep(1000);
check(!(await entry()), "no entry before a session");
await p.getByRole("button", { name: "Start Session" }).click();
await see(/^Playing\|Focus · Round 1 of 4\|Until \d\d:\d\d.* · \S/, "a round");
await ahead(25);
await see(/^Playing\|Break\|Until .* · Next: round 2$/, "the silent break");
await sleep(9000);
await see(/^Playing\|Break\|/, "still there 9 s later");
await ahead(5);
await see(/^Playing\|Focus · Round 2 of 4\|/, "the next round");
await ctl("pause");
await see(/^Paused\|Paused · Round 2 of 4\|2\d:\d\d left$/, "its Pause pauses the timer");
await ctl("play");
await see(/^Playing\|Focus · Round 2 of 4\|/, "its Play goes on");
await p.keyboard.press("Escape");
await p.getByRole("radio", { name: "None" }).click();
await see(/^Playing\|Focus · Round 2 of 4\|Until [^·]*$/, "None");
await p.getByRole("button", { name: "Stop Session" }).first().click();
let gone = "x";
for (let i = 0; i < 24 && gone; i++) { gone = await entry(); await sleep(250); }
check(!gone, `gone after Stop ${gone}`);
await browser.close();
finish(srv.stop);
