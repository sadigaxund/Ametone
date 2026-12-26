// DSK-25: Keep Playing When Closed in the desktop app: off, closing ends it; on, closing hides it, the icon opens the small player,
// which is the same player; Open Ametone brings the window back, Quit ends it and asks about unsaved changes.
// Needs Electron (desktop/node_modules or ELECTRON=<binary>), ffmpeg and a built UI.
// Usage: xvfb-run -a dbus-run-session node frontend/tests/desktop-tray-check.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { desktopEnv, loadPlaywright, REPO, reporter, sleep, tone, until } from "./guard-lib.mjs";

const { _electron } = await loadPlaywright();
const { check, finish } = reporter();
const DESK = path.join(REPO, "desktop");
const ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-tray-"));
const lib = path.join(dir, "music"), data = path.join(dir, "data");
fs.mkdirSync(lib); fs.mkdirSync(data);
fs.writeFileSync(path.join(data, "desktop.json"), JSON.stringify({ libraryDir: lib }));
// No system bar in the test: the answer to "is there one" comes from a stand-in command, first in PATH.
const bin = path.join(dir, "bin"), says = path.join(dir, "bar");
fs.mkdirSync(bin); fs.writeFileSync(says, "false");
fs.writeFileSync(path.join(bin, "gdbus"), `#!/bin/sh\necho "($(cat ${says}),)"\n`, { mode: 0o755 });
const env = desktopEnv({ PATH: `${bin}:${process.env.PATH}` });

async function open() {
  const app = await _electron.launch({ executablePath: ELECTRON, args: [DESK, `--user-data-dir=${data}`, "--mute-audio", "--autoplay-policy=no-user-gesture-required"], env });
  const page = await app.firstWindow();
  page.on("dialog", () => {});
  await page.waitForLoadState("domcontentloaded");
  await sleep(2500);
  await app.evaluate(({ dialog }) => { globalThis.asked = 0; globalThis.answer = 1; dialog.showMessageBoxSync = () => { globalThis.asked++; return globalThis.answer; }; });
  return { app, page };
}
const ended = (app) => new Promise((r) => { app.on("close", () => r(true)); setTimeout(() => r(false), 12000); });
/** [is the app's window visible, is the small one, the small one's size] */
const windows = (app) => app.evaluate(({ BrowserWindow }) => {
  const all = BrowserWindow.getAllWindows(), big = all.find((w) => w.webContents.getURL().startsWith("http")), small = all.find((w) => w !== big);
  return { big: big?.isVisible() ?? null, small: small?.isVisible() ?? null, size: small?.getContentSize() };
});
const closeBig = (app) => app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith("http")).close(); });
const press = (app) => app.evaluate(({ app: a }) => { a.ametoneTray.emit("click"); });

let app, page;
try {
  ({ app, page } = await open());
  await page.evaluate(() => { localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")); localStorage.setItem("ametone.shared", "off"); location.hash = "#/settings/playback"; });
  const row = page.getByRole("switch", { name: "Keep Playing When Closed" });
  await row.waitFor();
  check(await row.isDisabled() && await page.getByText("shows no app icons").isVisible(), "without a system bar the switch is greyed and says why");
  fs.writeFileSync(says, "true");
  const f = path.join(dir, "a.mp3");
  tone(f, 60);
  const LONG = "Two And A Title That Is Far Too Long For The Small Player To Show";
  for (const n of ["One", LONG]) await page.evaluate(async ([b64, name]) => {
    const form = new FormData(), bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    form.set("meta", JSON.stringify({ video_id: `tray${name.length}`, filename_base: `Song ${name} - Tester`, effects: {}, meta: { title: `Song ${name}`, artist: "Tester" } }));
    form.set("audio", new Blob([bytes]), "a.mp3"); form.set("original", new Blob([bytes]), "a.mp3");
    const r = await fetch("/library/upload", { method: "POST", body: form });
    if (!r.ok) throw new Error(await r.text());
  }, [fs.readFileSync(f).toString("base64"), n]);

  await page.reload();
  await row.waitFor();
  await until(async () => row.isEnabled());
  check(await row.isEnabled() && !(await row.isChecked()), "with one it can be switched on; off at first");
  await row.click();
  await sleep(500);
  check(JSON.parse(fs.readFileSync(path.join(data, "desktop.json"), "utf8")).keepPlaying === true, "kept on this computer");

  await page.evaluate(() => {
    location.hash = "#/library/all";
    globalThis.sounds = []; // the player's elements are not in the page: noted as they play
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { if (!globalThis.sounds.includes(this) && !this.src.startsWith("data:")) globalThis.sounds.push(this); return play.call(this); };
  });
  await page.getByText("Song One", { exact: true }).first().click();
  const time = () => page.evaluate(() => Math.max(-1, ...globalThis.sounds.map((a) => (a.paused ? -1 : a.currentTime))));
  await until(async () => (await time()) > 0.5);
  await closeBig(app);
  await sleep(700);
  const t0 = await time();
  await sleep(1200);
  let w = await windows(app);
  check(w.big === false && (await time()) > t0 + 0.8, `closing hides the window and the music plays on (${t0} to ${await time()})`);

  const opens = app.waitForEvent("window");
  await press(app);
  const mini = await opens;
  await until(async () => (await windows(app)).small === true);
  w = await windows(app);
  const card = mini.locator("[data-mini-player]");
  await card.waitFor();
  await sleep(500);
  const box = await card.boundingBox();
  check(w.small && w.big === false && Math.abs(box.height - w.size[1]) <= 1 && box.width === 320, `the icon opens the small player, as high as its card (${JSON.stringify(w.size)}, ${box.height})`);
  if (process.argv[2]) await mini.screenshot({ path: path.join(process.argv[2], "mini.png"), omitBackground: true });
  check(await mini.getByText("Song One").first().isVisible() && ["Shuffle", "Previous", "Pause", "Next", "Favorite", "Open Ametone"].length === (await Promise.all(["Shuffle", "Previous", "Pause", "Next", "Favorite", "Open Ametone"].map((n) => mini.getByRole("button", { name: n, exact: true }).count()))).filter((n) => n === 1).length, "title, heart, window icon and the buttons");
  const look = await mini.evaluate(() => { const c = getComputedStyle(document.querySelector("[data-mini-player]")); return [getComputedStyle(document.body).backgroundColor, c.borderRadius, c.fontFamily]; });
  check(look[0] === "rgba(0, 0, 0, 0)" && look[1] !== "0px" && look[2] === await page.evaluate(() => getComputedStyle(document.body).fontFamily), `the app's look (${look[1]})`);
  const at = mini.getByText(/^0:\d\d$/).first(), one = await at.innerText();
  await sleep(2300);
  check(await at.innerText() !== one, `the time runs (${one}, ${await at.innerText()})`);
  const bar = await mini.getByRole("slider", { name: "Seek" }).evaluate((e) => { const r = (e.closest("[data-orientation]:not([role])") ?? e.parentElement.parentElement).getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width]; });
  await mini.mouse.click(bar[0] + bar[2] / 2, bar[1]);
  check(await until(async () => Math.abs((await time()) - 30) < 4), `the line seeks (${await time()})`);
  await mini.getByRole("button", { name: "Pause", exact: true }).click();
  check(await until(async () => (await time()) === -1), "Pause pauses");
  await mini.getByRole("button", { name: "Play", exact: true }).click();
  check(await until(async () => (await time()) > 0), "Play goes on");
  await mini.getByRole("button", { name: "Favorite", exact: true }).click();
  check(await until(() => page.evaluate(async () => (await (await fetch("/library")).json()).items.some((t) => t.favorite))), "the heart");
  await mini.getByRole("button", { name: "Repeat: Repeat off" }).click();
  check(await mini.getByRole("button", { name: "Repeat: Repeat the list" }).isVisible(), "Repeat");
  await mini.getByRole("button", { name: "Next", exact: true }).click();
  check(await until(() => mini.getByText(`Song ${LONG}`).first().isVisible()), "Next, and the title follows");
  await sleep(1500);
  if (process.argv[2]) await mini.screenshot({ path: path.join(process.argv[2], "mini-long.png"), omitBackground: true });
  const moves = () => mini.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  check((await moves()) > 0 && (await mini.getByText(`Song ${LONG}`).count()) > 1, `a long title moves (${await moves()})`);
  await mini.getByRole("button", { name: "Next", exact: true }).hover();
  await sleep(1000);
  check((await page.locator("[role=tooltip]").count()) === 0 && (await mini.getByRole("button", { name: "Next", exact: true }).getAttribute("title")) === "Next", "a button's name shows here, not in the app's window");
  await press(app);
  await sleep(400);
  check((await windows(app)).small === false, "a second press closes it");
  await sleep(400);
  await press(app);
  await until(async () => (await windows(app)).small === true);
  await mini.keyboard.press("Escape");
  check(await until(async () => (await windows(app)).small === false), "Esc closes it");
  await sleep(400);
  await press(app);
  await until(async () => (await windows(app)).small === true);
  await mini.getByRole("button", { name: "Open Ametone" }).click();
  await sleep(500);
  w = await windows(app);
  check(w.big === true && w.small === false, "the window icon brings the app back");

  // Quit asks about unsaved changes.
  const id = await page.evaluate(async () => (await (await fetch("/library")).json()).items[0].id);
  await page.evaluate((i) => { location.hash = `#/library/edit/${i}`; }, id);
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await title.waitFor({ timeout: 20000 });
  await sleep(2500);
  await title.fill("Typed");
  await closeBig(app);
  await sleep(500);
  check((await windows(app)).big === false && (await app.evaluate(() => globalThis.asked)) === 0, "closing with unsaved changes hides too, nothing is lost and nothing asked");
  const quit = () => app.evaluate(({ app: a }) => { a.ametoneQuit(); });
  await quit();
  await sleep(1200);
  check((await app.evaluate(() => globalThis.asked)) === 1 && (await windows(app)).big === true && (await title.inputValue()) === "Typed", "Quit asks, Stay shows the window with what was typed");
  await closeBig(app);
  await sleep(500);
  check((await windows(app)).big === false, "and closing hides again");
  await app.evaluate(() => { globalThis.answer = 0; });
  let gone = ended(app);
  await quit().catch(() => {});
  check(await gone, "Quit and Leave end the app");

  ({ app, page } = await open());
  check(!!(await app.evaluate(({ app: a }) => !!a.ametoneTray)), "the icon is there at the next start");
  await page.evaluate(() => { location.hash = "#/settings/playback"; });
  const again = page.getByRole("switch", { name: "Keep Playing When Closed" });
  await until(async () => again.isEnabled().catch(() => false));
  await again.click();
  await sleep(500);
  gone = ended(app);
  await closeBig(app).catch(() => {});
  check(await gone, "switched off, closing ends the app");
} catch (e) {
  check(false, `stopped: ${String(e).slice(0, 600)}`);
  await app?.close().catch(() => {});
}
finish(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }));
