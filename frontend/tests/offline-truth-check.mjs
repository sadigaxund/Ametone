// What is on this device: deleted only when confirmed (LIB-71), never greyed (PHN-35), marked as it is (LIB-32), within the
// budget (SET-16), and it arrives as soon as the server answers.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/offline-truth-check.mjs <client build> [delete|here|marks|sizes|pictures|cover|bar]
import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { faultyProxy, loadPlaywright, reporter, serveDir, sleep, startBackend, until } from "./guard-lib.mjs";

const [dir, only] = process.argv.slice(2);
// Every part changes the library: without a name each runs in a process and on a server of its own, two at a time.
if (!only) {
  const left = ["delete", "here", "marks", "sizes", "pictures", "cover", "bar"];
  let bad = 0;
  const next = async () => {
    for (let part; (part = left.shift());) bad += (await new Promise((r) => spawn(process.execPath, [process.argv[1], dir, part], { stdio: "inherit" }).on("exit", r))) ? 1 : 0;
  };
  await Promise.all([next(), next()]);
  process.exit(bad ? 1 : 0);
}
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const site = await serveDir(dir), srv = await startBackend(`offline-${only ?? "all"}`), net = await faultyProxy(srv.base);
let browser;
process.on("uncaughtException", async (e) => { console.error(e); await browser?.close(); await srv.stop(); process.exit(1); });
const add = async (i, title, secs = 40, kb = 64) => {
  const mp3 = path.join(srv.dir, `${title}.mp3`), jpg = path.join(srv.dir, `${title}.jpg`), ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
  ff("-f", "lavfi", "-i", `color=c=0x${(0x204060 + i * 0x101010).toString(16)}:s=700x700`, "-frames:v", "1", jpg);
  ff("-f", "lavfi", "-i", `sine=${220 + i * 60}:d=${secs}`, "-i", jpg, "-map", "0", "-map", "1", "-b:a", `${kb}k`, "-c:v", "copy", "-disposition:v", "attached_pic", "-metadata", `title=${title}`, mp3);
  await srv.upload({ id: `o${i}`, title, audio: mp3 });
};
for (const [i, t] of ["Alpha", "Bravo", "Charlie"].entries()) await add(i, t);
const list = await srv.api("POST", "/playlists", { name: "Focus", kind: "manual" });
for (const t of await srv.items()) await srv.api("POST", `/playlists/${list.id}/tracks`, { track_id: t.track_id });
browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const KEPT = [{ kind: "playlist", key: list.id, name: "Focus" }];

async function open(prefs, { wide, cellular, hash = "#/library/all" } = {}) {
  net.fault = () => 0;
  const ctx = await browser.newContext({ viewport: wide ? { width: 1280, height: 800 } : { width: 390, height: 800 }, hasTouch: !wide, isMobile: !wide });
  await ctx.addInitScript(([base, o, cell]) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    if (!localStorage.getItem("ametone.server")) localStorage.setItem("ametone.server", JSON.stringify({ base, token: "", addresses: [base] }));
    if (!localStorage.getItem("ametone.offline.v1")) localStorage.setItem("ametone.offline.v1", JSON.stringify({ autoCopies: false, downloadOn: "any", ...o }));
    if (cell) Object.defineProperty(navigator, "connection", { value: Object.assign(new EventTarget(), { type: "cellular" }) });
  }, [net.base, prefs, !!cellular]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  await p.goto(`${site}/${hash}`);
  await p.locator("[data-pick-index]").first().waitFor({ timeout: 15000 });
  return p;
}
const files = (p) => p.evaluate(async () => {
  try {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("tracks");
    let n = 0, b = 0;
    for await (const [f, h] of d.entries()) if (f.endsWith(".ok")) n++; else if (!f.endsWith(".etag")) b += (await h.getFile()).size;
    return { n, b };
  } catch { return { n: 0, b: 0 }; }
});
const stored = (p, n, ms) => until(async () => (await files(p)).n === n, ms);
const row = (p, t) => p.locator("[data-pick-index]").filter({ hasText: t }).first();
const hint = (p, t) => row(p, t).evaluate((e) => [e, ...e.querySelectorAll("[title]")].map((x) => x.title).join(" "));
const grey = (p) => p.evaluate(() => [...document.querySelectorAll("[data-pick-index]")].filter((e) => e.matches("[aria-disabled=true],[data-disabled]") || e.querySelector("[data-row-main][aria-disabled=true],[data-row-main]:disabled,[data-row-main][data-disabled]")).length);
const setPrefs = (p, o) => p.evaluate((o) => localStorage.setItem("ametone.offline.v1", JSON.stringify({ ...JSON.parse(localStorage.getItem("ametone.offline.v1")), ...o })), o);
const keptNow = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("ametone.offline.v1")).kept.length);
const isList = (u) => u.pathname === `/playlists/${list.id}`;
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await sleep(900); };

const cases = {
  async here() {
    for (const [what, o] of [["the quality changed", { offlineQuality: "compact" }], ["a budget that is too small", { budgetGb: 0.0001 }], ["nothing kept any more", { kept: [] }]]) {
      const p = await open({ kept: KEPT });
      await stored(p, 3);
      await sleep(1500);
      await setPrefs(p, o);
      net.fault = () => "cut"; net.cut();
      await p.reload();
      await p.locator("[data-pick-index]").first().waitFor();
      await sleep(7000);
      check((await files(p)).n === 3 && (await grey(p)) === 0, `without the server and with ${what}, no row with a file is grey`);
      await row(p, "Bravo").locator("[data-row-main]").click();
      check(await until(() => p.evaluate(() => document.title.includes("Bravo") || !!document.querySelector("button[aria-label=Pause]")), 5000), "  and it plays");
      await p.context().close();
    }
  },
  async marks() {
    const p = await open({ kept: KEPT, downloadOn: "wifi" }, { cellular: true });
    await sleep(2500);
    check((await hint(p, "Alpha")).includes("Waiting for Wi-Fi"), "on mobile data with Wi-Fi Only a kept track waits for Wi-Fi");
    await go(p, `#/library/playlist/${list.id}`);
    check(await p.getByRole("button", { name: "Waiting for Wi-Fi" }).isVisible(), "the list's button says it too");
    check((await p.locator(".offline-pulse").count()) === 0, "and nothing pulses");
    await go(p, "#/settings/storage");
    check(await p.getByText("3 tracks wait for Wi-Fi").count() === 1, "Settings says it in words");
    await p.context().close();
    const q = await open({ kept: [] });
    await go(q, `#/library/playlist/${list.id}`);
    await sleep(1500);
    for (const [how, fault] of [["working", 0], ["silent", "silent"], ["gone", "cut"]]) {
      net.fault = () => fault;
      if (fault) net.cut();
      const ms = await q.evaluate(async () => {
        const b = [...document.querySelectorAll("button")].find((x) => /^Keep offline$/.test(x.getAttribute("aria-label") ?? "")), t0 = performance.now();
        const marks = () => [...document.querySelectorAll("[data-pick-index]")].filter((e) => /Waiting for|Downloading for|Kept offline/.test([e, ...e.querySelectorAll("[title]")].map((x) => x.title).join(" "))).length;
        b.click();
        while (marks() < 3 && performance.now() - t0 < 5000) await new Promise((r) => requestAnimationFrame(r));
        return Math.round(performance.now() - t0);
      });
      check(ms <= 150, `the marks follow a press with the server ${how} (${ms} ms)`);
      await q.getByRole("button", { name: /Kept offline\. Click|Waiting for|Downloading for offline/ }).first().click();
      net.fault = () => 0;
      await sleep(1500);
    }
    await q.context().close();
  },
  async sizes() {
    const t0 = Date.now();
    const p = await open({ kept: [] }); // kept only once the sizes are refused, so nothing is on its way before
    net.fault = (u) => (u.pathname === "/library/sizes" ? 500 : 0);
    await setPrefs(p, { kept: KEPT });
    await p.reload();
    await sleep(Math.max(0, 9000 - (Date.now() - t0)));
    check((await files(p)).n === 0, "nothing downloads while the sizes are not known");
    net.fault = () => 0;
    const t1 = Date.now();
    check(await stored(p, 3, 15000), `everything is stored soon after the server answers (${((Date.now() - t1) / 1000).toFixed(1)} s)`);
    await p.context().close();
    const q = await open({ kept: KEPT, budgetGb: 0.0011 });
    await stored(q, 3);
    const before = await files(q);
    net.fault = (u) => (u.pathname === "/library/sizes" ? 500 : 0);
    await add(7, "Delta", 200, 320);
    const d = (await srv.items()).find((t) => t.title === "Delta");
    await srv.api("POST", `/playlists/${list.id}/tracks`, { track_id: d.track_id });
    await q.reload();
    await sleep(9000);
    check((await files(q)).b === before.b, `a new track of unknown size does not go over the budget (${before.b} bytes, then ${(await files(q)).b})`);
    check((await hint(q, "Delta")).includes("Waiting for the server"), "it waits for the server");
    net.fault = () => 0;
    check(await until(async () => (await hint(q, "Delta")).includes("Waiting for space"), 12000), "and then for space");
    check((await files(q)).b === before.b, "still within the budget");
  },
  async pictures() {
    const bad = (await srv.items()).find((t) => t.title === "Bravo");
    const p = await open({ kept: [] });
    net.fault = (u) => (/cover/.test(u.pathname) && (u.pathname.includes(`/library/${bad.id}/`) || (bad.cover_hash && u.pathname.includes(bad.cover_hash))) ? 500 : 0);
    await setPrefs(p, { kept: KEPT });
    await p.reload();
    const names = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("ametone-offline-pictures"); r.onsuccess = () => { try { const q = r.result.transaction("p").objectStore("p").getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result.length); }; } catch { ok(0); } }; }));
    check(await until(async () => (await names()) >= 4, 20000), "one picture the server cannot give: the others are stored");
    net.fault = () => 0;
    await p.reload();
    check(await until(async () => (await names()) === 6, 20000), "it is there at a later sync");
    await sleep(1500);
    const urls = await p.evaluate(() => [...document.querySelectorAll("[data-pick-index] img")].map((i) => i.src).filter((s) => s.startsWith("blob:")));
    await go(p, "#/settings/storage");
    await p.getByRole("button", { name: "Clear", exact: true }).click();
    await p.getByRole("alertdialog").or(p.getByRole("dialog")).getByRole("button", { name: "Clear" }).click();
    await until(async () => (await names()) === 0);
    await sleep(800);
    const open_ = await p.evaluate((u) => Promise.all(u.map((x) => fetch(x).then(() => 1, () => 0))), urls);
    check(urls.length === 3 && !open_.includes(1), `no address of a cleared picture opens (${urls.length} tried)`);
  },
  async cover() {
    const p = await open({ kept: [] });
    await (await p.context().newCDPSession(p)).send("Network.setCacheDisabled", { cacheDisabled: true });
    const width = () => p.evaluate(() => Math.max(0, ...[...document.querySelectorAll("[data-player][role=dialog] img")].map((i) => (i.complete ? i.naturalWidth : 0))));
    for (const [title, ms] of [["Alpha", 3000], ["Bravo", 9000]]) {
      const end = Date.now() + ms;
      let asked = 0;
      net.fault = (u) => { if (/cover/.test(u.pathname) && !u.searchParams.has("s")) { asked++; return Date.now() < end ? "cut" : 0; } return 0; };
      await row(p, title).locator("[data-row-main]").click();
      await sleep(900);
      await p.evaluate(() => document.querySelector("button[aria-label='Open Player']").click());
      await sleep(Math.max(0, end - Date.now()));
      check((await width()) <= 100, `${title}: only the small picture while the full one fails`);
      const t0 = Date.now();
      check((await until(async () => (await width()) >= 600, 12000)) && Date.now() - t0 < (ms > 5000 ? 11000 : 5500), `  failing for ${ms / 1000} s, it is sharp ${((Date.now() - t0) / 1000).toFixed(1)} s after (asked ${asked} times)`);
      await p.goBack();
      await sleep(800);
    }
    // The full picture fails for the <img>, but this device gets its own copy while the player is open.
    net.fault = (u) => (/cover/.test(u.pathname) && !u.searchParams.has("s") ? "cut" : 0);
    await row(p, "Charlie").locator("[data-row-main]").click();
    await sleep(900);
    await p.evaluate(() => document.querySelector("button[aria-label='Open Player']").click());
    await sleep(900);
    await p.locator('[data-player][role=dialog] button[aria-label="More for this track"]').click();
    await sleep(600);
    await p.getByRole("button", { name: "Keep Offline", exact: true }).last().click();
    check(await until(async () => (await width()) === 600, 20000), "the open player shows this device's copy as soon as it is stored");
  },
  async bar() {
    for (const wide of [false, true]) {
      const at = [];
      for (const budgetGb of [1, 0.0007]) {
        const p = await open({ kept: KEPT, budgetGb }, { wide });
        await stored(p, budgetGb === 1 ? 3 : 2);
        await sleep(1500);
        await go(p, "#/settings/storage");
        await p.getByText("Budget Left").first().waitFor();
        await p.getByText("Storage & Offline", { exact: true }).last().evaluate((e) => { e.style.scrollMarginTop = "90px"; e.scrollIntoView({ block: "start" }); });
        await sleep(600);
        at.push(await p.evaluate(() => {
          const m = document.querySelector("[role=meter]"), box = m.parentElement.closest("div.py-3") ?? m.parentElement, r = box.getBoundingClientRect();
          const w = [...m.children].map((c) => c.getBoundingClientRect());
          const bg = (x) => getComputedStyle(x).backgroundColor;
          return { places: [...box.querySelectorAll("dt,dd,[role=meter]")].map((e) => { const q = e.getBoundingClientRect(); return e.tagName === "DD" ? Math.round(q.right - r.left) + "," + Math.round(q.top - r.top) : Math.round(q.left - r.left) + "," + Math.round(q.top - r.top); }).join(" "), filled: w.length ? Math.max(...w.map((x) => x.right)) >= m.getBoundingClientRect().right - 1 : false, last: m.children.length ? bg(m.children[m.children.length - 1]) : "", text: box.innerText.replace(/\s+/g, " "), alerts: document.querySelectorAll("[role=alert]").length };
        }));
        if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `bar-${wide ? "wide" : "phone"}-${budgetGb === 1 ? "room" : "full"}.png`) });
        await p.context().close();
      }
      const [room, full] = at, who = wide ? "computer" : "phone";
      check(room.places === full.places && /Waiting/.test(room.text), `${who}: the same four numbers at the same places with and without waiting tracks`);
      check(full.filled && !room.filled, `${who}: a full budget fills the bar to its end`);
      check(full.alerts === 0 && !/Full/.test(full.text), `${who}: no box (${full.text})`);
    }
  },
  async delete() {
    const p = await open({ kept: KEPT });
    check(await stored(p, 3), "a kept playlist is stored");
    net.fault = (u) => (isList(u) ? 500 : 0);
    await p.reload();
    await sleep(7000);
    check((await files(p)).n === 3, "the playlist answered with an error: nothing is deleted");
    net.fault = (u) => (isList(u) ? 404 : 0);
    await p.reload();
    await sleep(7000);
    check((await files(p)).n === 3 && (await keptNow(p)) === 1, "not found, while the list of playlists still has it: nothing is deleted, it stays kept");
    net.fault = () => 0;
    const one = (await srv.items()).find((t) => t.title === "Bravo");
    await srv.api("DELETE", `/playlists/${list.id}/tracks/${encodeURIComponent(one.track_id)}`).catch(() => srv.api("PATCH", `/playlists/${list.id}`, { track_ids: [] }));
    await p.reload();
    check(await until(async () => (await files(p)).n < 3, 12000), "a track taken out of the playlist goes");
    await srv.api("DELETE", `/playlists/${list.id}`);
    await p.reload();
    check((await stored(p, 0, 12000)) && (await keptNow(p)) === 0, "a playlist that was deleted goes, and is forgotten");
  },
};
for (const [name, run] of Object.entries(cases)) if (!only || only === name) await run();
await browser.close();
finish(() => srv.stop());
