// A library on another server (the desktop app's way): a track opened for editing plays in the preview, also when a
// Study session is ended for it, and Save rebuilds it there.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/remote-edit-check.mjs   (ffmpeg, npm run build)
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const owner = await startBackend("remote-edit-owner");
const here = await startBackend("remote-edit-here", { SAVE_DIRECTORY: undefined, REMOTE_URLS: owner.base });
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
try {
  const wav = path.join(owner.dir, "a.wav");
  tone(wav, 40);
  await owner.upload({ id: "remedit", title: "Far Song", audio: wav, original: wav });
  const [item] = await owner.items();
  for (const [name, viewport] of [["computer", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const ctx = await newContext(browser, { viewport });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const failed = [];
    page.on("response", (r) => { if (/\/(preview|silence-info)/.test(r.url()) && !r.ok() && r.status() !== 416) failed.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    const heard = () => page.getByLabel("Position and length").innerText().then((t) => Number(t.trim().match(/^(\d+):(\d+)/)?.[2] ?? 0));
    const plays = async () => { for (let i = 0; i < 40; i++) { if (await heard() >= 2) return true; await sleep(250); } return false; };

    await page.goto(`${here.base}/#/study`);
    await page.getByRole("button", { name: "Start Session", exact: true }).click();
    await page.locator("[data-study-island]").waitFor();
    await page.evaluate((id) => { location.hash = `#/library/edit/${id}`; }, item.id);
    const play = page.locator("[data-island=import]").getByRole("button", { name: "Play", exact: true });
    await play.waitFor();
    await page.waitForFunction(() => { const b = document.querySelector("[data-island=import] button[aria-label=Play]"); return b && !b.disabled; });
    await play.click();
    await page.getByRole("button", { name: "End Session", exact: true }).click();
    check(await plays(), `${name}: after End Session the preview plays`);
    check(await page.locator("[data-study-island]").count() === 0, `${name}: the session is over`);
    check(!(await page.getByText("The preview could not play").count()) && !failed.length, `${name}: nothing it asks for fails (${failed.slice(0, 3)})`);

    if (name === "computer") {
      const old = (await owner.items())[0].updated_at;
      await page.getByRole("button", { name: /Lo-Fi|Slowed|Nightcore|Warm/ }).first().click();
      await sleep(2500);
      check(await page.locator("[data-island=import]").getByRole("button", { name: "Pause", exact: true }).count() === 1 && !failed.length, `${name}: an effect changed while it plays keeps it playing (${failed.slice(0, 3)})`);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByText("Saved and rebuilt").first().waitFor({ timeout: 40000 });
      const after = await owner.items();
      check(after.length === 1 && after[0].updated_at !== old, `${name}: Save rebuilds the track on its server, in place`);
    }
    await ctx.close();
  }
} catch (e) {
  check(false, `error: ${String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")}`);
} finally {
  await browser.close().catch(() => {});
  await here.stop();
}
finish(() => owner.stop());
