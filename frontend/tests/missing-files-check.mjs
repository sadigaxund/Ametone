// LIB-62 and LIB-63 on the page: the mark and menu of a missing track, lists that play past it, the filter, Stats, the
// notice, and the banner for a folder that is away.
// Usage (own backend; ffmpeg, npm run build): node frontend/tests/missing-files-check.mjs   (SHOTS=<dir> keeps pictures)
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const s = await startBackend("missing");
const lib = path.join(s.dir, "music");
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 250) { if (await fn()) return true; await sleep(250); } return false; };
const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`) });
try {
  const names = ["Alpha", "Bravo", "Charlie", "Delta"];
  for (const [i, t] of names.entries()) {
    const f = path.join(s.dir, `${t}.mp3`);
    tone(f, 5, 300 + 60 * i);
    await s.upload({ id: `missing${i}xxxx`, title: t, audio: f });
  }
  const items = await s.items();
  const by = Object.fromEntries(items.map((t) => [t.title, t]));
  const pl = await s.api("POST", "/playlists", { name: "Mix" });
  for (const t of names) await s.api("POST", `/playlists/${pl.id}/tracks`, { track_id: by[t].track_id });

  for (const [width, size] of [[1280, "computer"], [390, "phone"]]) {
    const phone = width < 600;
    const ctx = await newContext(browser, { viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.setDefaultTimeout(10000);
    await p.goto(`${s.base}/#/library/playlist/${pl.id}`);
    await p.getByText("Charlie", { exact: true }).first().waitFor();
    await sleep(1500);
    const file = path.join(lib, by.Bravo.rel_path), kept = path.join(s.dir, "bravo-kept.mp3");
    fs.renameSync(file, kept);
    const mark = p.getByRole("button", { name: /^File not found\. Last seen at Bravo/ });
    check(await until(() => mark.count()), `${size}: the mark appears by itself`);
    check(await p.getByText("1 track lost its file", { exact: true }).count() === 1, `${size}: and one message says so`);
    await shot(p, `${size}-list`);
    if (phone) await mark.tap(); else await mark.hover();
    await p.getByText(phone ? "File not found" : "File not found. Last seen at Bravo - Tester.mp3", { exact: true }).first().waitFor();
    check(true, `${size}: ${phone ? "a tap" : "hovering"} says what it is`);
    await shot(p, `${size}-mark`);
    if (phone) await p.keyboard.press("Escape"); else await p.mouse.move(2, 2);
    await sleep(400);

    await p.getByRole("button", { name: "More actions for Bravo" }).click();
    const act = (name) => (phone ? p.getByRole("button", { name, exact: true }) : p.getByRole("menuitem", { name, exact: true }));
    await act("Look Again").waitFor();
    check(await act("Remove").count() === 1 && await act("Edit").count() === 0 && await p.getByText("Bravo - Tester.mp3", { exact: true }).count() >= 1, `${size}: its menu: where it was, Look Again and Remove`);
    await sleep(350);
    await shot(p, `${size}-menu`);
    await act("Look Again").click();
    check(await until(() => p.getByText("The file is still not found").count()), `${size}: Look Again answers`);

    // Play the list from the missing one: the next one that is there plays, and the list never holds the lost one.
    await p.getByRole("button", { name: /^Play/ }).first().click();
    // Each track is 5 s: the list plays to its end by itself.
    const heard = [];
    for (let i = 0; i < 50; i++) {
      const t = await p.evaluate(() => navigator.mediaSession.metadata?.title);
      if (t && heard.at(-1) !== t) heard.push(t);
      if (heard.length >= 3) break;
      await sleep(400);
    }
    check(heard.includes("Alpha") && heard.includes("Charlie") && !heard.includes("Bravo"), `${size}: the list plays past it (${heard.join(", ")})`);

    await p.getByRole("button", { name: /^Filters/ }).click();
    await p.getByText("Only missing files").click();
    await p.keyboard.press("Escape");
    check(await until(async () => await p.getByRole("button", { name: "More actions for Charlie" }).count() === 0) && await mark.count() === 1, `${size}: Only missing files`);
    await shot(p, `${size}-filter`);
    await p.getByRole("button", { name: "Clear all" }).click();

    await p.goto(`${s.base}/#/stats`);
    const line = p.getByText("File not found", { exact: true });
    await line.waitFor();
    await line.scrollIntoViewIfNeeded();
    await shot(p, `${size}-stats`);
    await line.locator("xpath=..").getByRole("button", { name: "Show" }).click();
    check(await until(() => mark.count()) && await p.getByRole("button", { name: "More actions for Charlie" }).count() === 0, `${size}: Stats shows them as a list`);

    await p.goto(`${s.base}/#/library/playlist/${pl.id}`);
    fs.mkdirSync(path.join(lib, "Elsewhere"), { recursive: true });
    fs.renameSync(kept, path.join(lib, "Elsewhere", "b.mp3"));
    check(await until(async () => await mark.count() === 0 && await p.getByRole("button", { name: "More actions for Bravo" }).count() === 1), `${size}: back in another folder: the mark goes by itself`);
    by.Bravo.rel_path = "Elsewhere/b.mp3";
    if (!phone) { fs.renameSync(path.join(lib, "Elsewhere", "b.mp3"), path.join(lib, "Bravo - Tester.mp3")); by.Bravo.rel_path = "Bravo - Tester.mp3"; await sleep(4000); }
    else {
      // The whole folder away.
      const side = path.join(s.dir, "unplugged");
      fs.renameSync(lib, side);
      fs.mkdirSync(lib);
      const banner = p.locator("[data-top-pill=library]");
      await p.reload();
      check(await until(() => banner.count()), `${size}: the folder away is one pill`);
      await banner.getByRole("button").first().click();
      check(await until(() => p.getByText("Can't Reach the Music Folder").count()), `${size}: its details name the folder`);
      await p.keyboard.press("Escape");
      check(await p.getByRole("button", { name: /^File not found/ }).count() === 0, `${size}: nothing is marked missing`);
      await shot(p, `${size}-away`);
      fs.rmdirSync(lib);
      fs.renameSync(side, lib);
      await p.getByRole("button", { name: "Retry" }).first().click({ timeout: 3000 }).catch(() => {}); // the page may have noticed first
      check(await until(async () => await banner.count() === 0), `${size}: Retry, and it is gone`);
      // Remove for good.
      fs.rmSync(path.join(lib, "Elsewhere", "b.mp3"));
      await until(() => p.getByRole("button", { name: /^File not found/ }).count());
      await p.getByRole("button", { name: "More actions for Bravo" }).click();
      await act("Remove").click();
      await p.getByRole("alertdialog").or(p.getByRole("dialog")).getByRole("button", { name: "Remove" }).click();
      check(await until(async () => !(await s.items()).some((t) => t.title === "Bravo")) && (await s.api("GET", "/library/trash")).items.length === 0, `${size}: Remove takes it out for good`);
    }
    check(errors.length === 0, `${size}: no page errors ${errors.join(" ").slice(0, 200)}`);
    await ctx.close();
  }
} catch (e) {
  check(false, String(e).slice(0, 600));
} finally {
  await browser.close();
  await s.stop();
}
finish();
