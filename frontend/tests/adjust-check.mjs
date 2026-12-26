// Adjust (LIB-77): on every picture that can be changed, the square chosen is the square saved, and opening it again starts
// from the whole picture where it was left. The test picture has a colour per third, so a pixel tells which part is shown.
// Usage: AMETONE_PYTHON=<python> [AMETONE_UI_DIR=<build>] [SHOTS=<folder>] node frontend/tests/adjust-check.mjs [phone|computer]
import { execFileSync } from "node:child_process";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("adjust");
let browser;
const thirds = path.join(srv.dir, "thirds.png");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=red:s=400x400", "-f", "lavfi", "-i", "color=lime:s=400x400", "-f", "lavfi", "-i", "color=blue:s=400x400", "-filter_complex", "hstack=3", "-frames:v", "1", thirds]);
const j = (m, u, b) => fetch(srv.base + u, { method: m, headers: { "content-type": "application/json" }, body: b && JSON.stringify(b) }).then((r) => r.json());
/** The colour in the middle of a stored picture, and its shape. */
const middle = (p, url) => p.evaluate(async (u) => {
  const b = await createImageBitmap(await (await fetch(u, { cache: "no-store" })).blob()), c = new OffscreenCanvas(b.width, b.height), x = c.getContext("2d");
  x.drawImage(b, 0, 0);
  const [r, g, l] = x.getImageData(b.width / 2, b.height / 2, 1, 1).data;
  return { colour: r > 150 ? "red" : g > 150 ? "green" : l > 150 ? "blue" : "?", square: b.width === b.height };
}, url);
const stage = (p) => p.locator("[data-adjust-stage]");
const left = (p) => stage(p).locator("img").evaluate((e) => Math.round(new DOMMatrix(getComputedStyle(e).transform).e / e.parentElement.clientWidth * 100));
async function drag(p, by) {
  await stage(p).locator("img").waitFor();
  await sleep(300);
  const b = await stage(p).boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2 + b.width * by, b.y + b.height / 2, { steps: 6 });
  await p.mouse.up();
}
const done = (p) => p.getByRole("button", { name: "Done", exact: true }).click();

try {
  const mp3 = path.join(srv.dir, "a.mp3");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=300:d=5", mp3]);
  await srv.upload({ id: "one", title: "One", artist: "Ann", audio: mp3 });
  const track = (await j("GET", "/library")).items[0];
  const list = await j("POST", "/playlists", { name: "Mix", kind: "manual" });
  const share = await j("POST", "/shares", { kind: "tracks", ref: "Shared", title: "Shared", track_ids: [track.track_id], duration: "7d" });
  browser = await chromium.launch({ channel: "chromium", args: ["--mute-audio"] });
  const run = async (name, viewport) => {
    const ctx = await browser.newContext({ viewport, serviceWorkers: "block", hasTouch: name === "phone", isMobile: name === "phone" });
    await ctx.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    const shot = (what) => process.env.SHOTS && p.screenshot({ path: path.join(process.env.SHOTS, `${name}-${what}.png`) });
    /** One place: `open` its editor, `file` the input, `adjust` presses Adjust, `save`, `url` the stored picture. */
    const place = async (what, { open, file, adjust, save, url }) => {
      await open();
      await p.locator(file).setInputFiles(thirds);
      await sleep(400);
      await shot(`${what}-editor`);
      await adjust();
      check((await (await stage(p).locator("img").elementHandle()).evaluate((e) => e.naturalWidth)) === 1200, `${name} ${what}: starts from the whole picture`);
      await drag(p, 1.2); // far to the right: the left third
      await shot(`${what}-adjust`);
      const at = await left(p);
      check(at === 0, `${name} ${what}: it stops at the picture's edge (${at})`);
      await done(p);
      await save();
      await sleep(700);
      const m = await middle(p, await url());
      check(m.colour === "red" && m.square, `${name} ${what}: the chosen square is saved (${JSON.stringify(m)})`);
      await open();
      await adjust();
      await stage(p).locator("img").waitFor();
      await sleep(300);
      const again = [await stage(p).locator("img").evaluate((e) => e.naturalWidth), await left(p)];
      check(again[0] === 1200 && again[1] === 0, `${name} ${what}: opened again it is the whole picture, where it was left (${again})`);
      await drag(p, -3);
      await done(p);
      await save();
      await sleep(700);
      const n = await middle(p, await url());
      check(n.colour === "blue", `${name} ${what}: and it can be moved anew (${n.colour})`);
    };
    const away = async () => { await p.goto("about:blank"); };
    const dialogSave = () => p.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
    const corner = () => p.getByRole("button", { name: "Adjust image" }).click();
    await place("track", {
      open: async () => { await away(); await p.goto(`${srv.base}/#/library/edit/${track.id}`); await p.getByRole("button", { name: "Change cover" }).waitFor(); await sleep(1500); },
      file: 'input[aria-label="Cover image file"]',
      adjust: async () => { await p.getByRole("button", { name: "Change cover" }).click(); await p.getByRole("menuitem", { name: "Adjust" }).click(); },
      save: async () => { await p.getByRole("button", { name: "Save", exact: true }).first().click(); await sleep(1500); },
      url: () => `${srv.base}/library/${track.id}/cover?v=${Date.now()}`,
    });
    const header = async (hash, edit, item) => { await away(); await p.goto(`${srv.base}/#/library/${hash}`); await p.getByRole("button", { name: edit }).first().click(); if (item) await p.getByRole("menuitem", { name: item }).or(p.getByRole("dialog").getByRole("button", { name: item })).first().click(); };
    await place("playlist", { open: () => header(`playlist/${list.id}`, "Edit Mix", /^Edit/), file: 'input[aria-label="Playlist cover file"]', adjust: corner, save: () => p.getByRole("dialog").getByRole("button", { name: /^Save/ }).click(), url: () => `${srv.base}/playlists/${list.id}/cover?v=${Date.now()}` });
    await place("group", { open: () => header("browse/artist/Ann", "Edit Ann", /Image|Picture/), file: 'input[aria-label="Cover image file"]', adjust: corner, save: dialogSave, url: () => `${srv.base}/facets/artist/Ann/cover?v=${Date.now()}` });
    await place("shared", { open: () => header(`shared/${share.token}`, "Edit"), file: 'input[aria-label="Image file"]', adjust: corner, save: dialogSave, url: () => `${srv.base}/shares/${share.token}/image?v=${Date.now()}` });
    await ctx.close();
  };
  const sizes = [["phone", { width: 360, height: 740 }], ["computer", { width: 1400, height: 860 }]];
  for (const [name, size] of sizes) if (!process.argv[2] || process.argv[2] === name) await run(name, size).catch((e) => check(false, `${name}: ${String(e).slice(0, 400)}`));
  // Another picture set some other way: what was kept is of the old one, and is not offered.
  await j("PUT", "/facets/artist/Ann/cover", { cover_base64: (await import("node:fs")).readFileSync(thirds).toString("base64") });
  check((await j("GET", `/pictures/full?kind=group&id=${encodeURIComponent("artist\nAnn")}`)).full_base64 === null, "a picture changed elsewhere starts from itself");
} finally {
  await browser?.close();
  await srv.stop();
}
finish();
