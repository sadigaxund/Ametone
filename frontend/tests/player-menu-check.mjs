// PLY-60, LIB-31: the ⋮ in the player: what it holds, where it leads and back, and what Keep Offline says.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/player-menu-check.mjs [phone|computer] [folder for screenshots]   (ffmpeg, a fresh build)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("player-menu");
process.on("uncaughtException", async (e) => { console.error(e.message.split("\n")[0], e.stack.split("\n").filter((l) => /check\.mjs/.test(l))[1] ?? ""); await srv.stop(); process.exit(1); });
for (const [i, t] of ["Alpha", "Bravo", "Charlie"].entries()) {
  const mp3 = path.join(srv.dir, `${t}.mp3`), jpg = path.join(srv.dir, `${t}.jpg`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `mandelbrot=size=900x900:start_scale=${1 + i}`, "-frames:v", "1", jpg]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=220:d=120", "-i", jpg, "-map", "0", "-map", "1", "-c:v", "copy", "-disposition:v", "attached_pic", "-metadata", `title=${t}`, "-metadata", "artist=Tester", ...(i < 2 ? ["-metadata", "album=First Album"] : []), mp3]);
  await srv.upload({ id: `menu${i}`, title: t, audio: mp3});
}
for (const t of (await srv.items()).filter((x) => x.title !== "Charlie")) await srv.api("PATCH", `/library/${t.id}`, { album: "First Album" });
const items = await srv.items(), idOf = (t) => items.find((x) => x.title === t);
const pl = await srv.api("POST", "/playlists", { name: "Focus", kind: "manual" });
await srv.api("POST", `/playlists/${pl.id}/tracks`, { track_id: idOf("Alpha").track_id });
const browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await fn()) return true; return false; };
const [only, shots] = process.argv.slice(2);
for (const phone of [true, false].filter((x) => !only || only === (x ? "phone" : "computer"))) {
  const name = phone ? "phone" : "computer";
  const ctx = await newContext(browser, { viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript((key) => {
    localStorage.setItem("ametone.shared", "off");
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    if (!localStorage.getItem("ametone.offline.v1")) localStorage.setItem("ametone.offline.v1", JSON.stringify({ downloadOn: "any", kept: [{ kind: "playlist", key, name: "Focus" }] }));
  }, pl.id);
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => check(false, `page error: ${e.message}`));
  await p.goto(`${srv.base}/#/library/all`);
  const row = (t) => p.locator("[data-pick-index] [data-row-main]").filter({ hasText: t }).first();
  await row("Alpha").waitFor();
  await until(() => p.evaluate(() => [...document.querySelectorAll("[data-pick-index] [data-row-main]")].some((e) => /Kept offline/.test(e.title))), 15000);
  const dots = () => p.locator('[data-player][role=dialog] button[aria-label="More for this track"], [data-pane=player] button[aria-label="More for this track"]').last();
  const entries = () => p.evaluate((ph) => {
    const box = ph ? [...document.querySelectorAll("[role=dialog]")].filter((d) => d.dataset.state === "open" && !d.hasAttribute("data-player")).pop() : document.querySelector("[role=menu]");
    return box ? [...box.querySelectorAll(ph ? "button" : "[role=menuitem]")].filter((e) => e.offsetWidth).map((e) => e.textContent.trim() + (e.disabled || e.getAttribute("aria-disabled") === "true" ? " (off)" : "")) : [];
  }, phone);
  const full = async () => { await p.evaluate(() => document.querySelector("button[aria-label='Open Player']").click()); await sleep(900); };
  const open = async () => { await dots().click(); await sleep(700); };
  const pick = (label) => (phone ? p.getByRole("button", { name: label, exact: true }) : p.getByRole("menuitem", { name: label, exact: true })).last().click();
  const shut = async () => { await p.keyboard.press("Escape"); await sleep(500); };
  const player = () => p.locator("[data-player][role=dialog]").count();
  // The phone's sheet has the rarest first and Add To last (LIB-73).
  const want = (got, list) => JSON.stringify(got) === JSON.stringify(name === "phone" && list[0] === "Add To" ? [...list.slice(1), list[0]] : list);
  await row("Alpha").click();
  await sleep(1000);
  await full();
  await open();
  let got = await entries();
  check(want(got, ["Add To", "Kept with Focus (off)", "Go to Album", "Edit"]), `${name}: in a kept playlist, ${got.join(", ")}`);
  if (shots) await p.screenshot({ path: path.join(shots, `menu-${name}.png`) });
  await pick("Go to Album");
  check(await until(async () => /browse\/album\/First/.test(p.url()) && (await player()) === 0), `${name}: Go to Album closes the player and opens the album`);
  await sleep(600);
  check(/browse\/album\/First/.test(p.url()), `${name}: and stays there`);
  await p.goBack();
  check(await until(async () => /library\/all|library$/.test(p.url()) && (await player()) === 0), `${name}: Back goes to the list, not into the player (${p.url().split("#")[1]})`);
  await full();
  await open();
  await pick("Edit");
  check(await until(async () => /library\/edit\//.test(p.url()) && (await player()) === 0, 9000), `${name}: Edit opens the editor`);
  await sleep(900);
  await p.goBack();
  await until(async () => /library\/all|library$/.test(p.url()));
  check(/library\/all|library$/.test(p.url()), `${name}: Back leaves it again`);
  await sleep(600);
  await row("Charlie").click();
  await sleep(900);
  await full();
  await open();
  got = await entries();
  check(want(got, ["Add To", "Keep Offline", "Go to Album (off)", "Edit"]), `${name}: not kept and without an album, ${got.join(", ")}`);
  await pick("Keep Offline");
  await sleep(1200);
  await open();
  got = await entries();
  check(got.includes("Don't Keep"), `${name}: kept itself, ${got.join(", ")}`);
  await pick("Don't Keep");
  await sleep(900);
  if (phone) {
    await open();
    await pick("Add To");
    check(await until(() => p.getByText("Focus", { exact: true }).last().isVisible()) && (await player()) === 1, "phone: Add To opens over the player");
    await shut();
  }
  if (!phone) {
    await p.getByRole("button", { name: "Minimize Player" }).click();
    await until(async () => (await player()) === 0 && (await p.locator(".full-player").count()) === 0);
    // Beside the library, the same menu.
    if (shots) await p.screenshot({ path: path.join(shots, 'panel.png') });
    await p.locator('[data-pane=player] button[aria-label="More for this track"]').click();
    await sleep(500);
    check((await entries()).length === 4, "computer: the player beside the library has it too");
    await shut();
    // The pictures of what is kept count in Storage & Offline, and the lists have them without the server.
    const used = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("ametone-offline-pictures"); r.onsuccess = () => { const q = r.result.transaction("p").objectStore("p").getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.map((b) => b.size)); }; }; }));
    check(await until(async () => (await used()).length === 2, 15000), "one kept track: its large and its small picture");
    const audio = await p.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("tracks"); let n = 0; for await (const [f, h] of d.entries()) if (/_(original|compact)$/.test(f)) n += (await h.getFile()).size; return n; });
    // A picture of 5 MB in the large one's place: whole MB on screen must tell it from the track alone.
    await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("ametone-offline-pictures"); r.onsuccess = () => { const t = r.result.transaction("p", "readwrite"), s = t.objectStore("p"); s.getAllKeys().onsuccess = (e) => s.put(new Blob([new Uint8Array(5 * 1024 ** 2)]), e.target.result.find((k) => !k.startsWith("s:"))); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
    await p.evaluate(() => { location.hash = "#/settings/storage"; });
    await p.reload();
    const mb = Math.round((audio + (await used()).reduce((a, b) => a + b, 0)) / 1024 ** 2);
    check(await until(() => p.getByText(new RegExp(`^${mb} MB of`)).isVisible(), 15000), `Storage & Offline counts track and pictures (${mb} MB, the track alone ${Math.round(audio / 1024 ** 2)} MB)`);
    await p.route(/\/covers\/|\/cover\b/, (r) => r.abort());
    await p.evaluate(() => { location.hash = "#/library/all"; });
    await p.reload();
    await row("Alpha").waitFor();
    check(await until(() => p.evaluate(() => { const r = [...document.querySelectorAll("[data-pick-index]")].find((e) => /Alpha/.test(e.textContent)), i = r?.querySelector("img"); return !!i && i.src.startsWith("blob:") && i.naturalWidth > 0; })), "a kept track's row has its picture without the server's");
  }
  // Its file is not found on the server: it plays from this device, and Edit is greyed in its place.
  const f = path.join(srv.dir, "music", idOf("Alpha").rel_path), missing = async () => !!(await srv.items()).find((x) => x.title === "Alpha")?.missing;
  fs.renameSync(f, `${f}.away`);
  await until(missing, 20000);
  await p.goto(`${srv.base}/#/library/all`);
  await p.reload();
  await row("Alpha").click();
  await sleep(1200);
  if (phone) await full();
  await open();
  got = await entries();
  check(want(got, ["Go to Album", "Edit (off)"]), `${name}: its file is not found, ${got.join(", ")}`);
  fs.renameSync(`${f}.away`, f);
  await until(async () => !(await missing()), 20000);
  await ctx.close();
}
await browser.close();
finish(srv.stop);
