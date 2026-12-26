// IMP-40 in the phone's own library: Edit opens Import's editor, Save writes the file, Cancel and Back leave, typed
// changes stay (NAV-4), another track asks first (NAV-6), and Adjust keeps the whole picture on the phone (LIB-77). A stand-in replaces the Android plugin.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/phone-editor-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node phone-editor-check.mjs <app build>"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : decodeURIComponent(p));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${site.address().port}`;
const browser = await chromium.launch({ args: ["--mute-audio"] });
const file = (rel, title) => ({ uri: `content://f/${rel}`, rel, name: rel, title, artist: "Tester", album: "", size: 1000 + title.length, modified: 1_700_000_000_000, duration: 180 });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((files) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    globalThis.Capacitor = { convertFileSrc: (u) => u, isNativePlatform: () => true, Plugins: { AmetoneLibrary: {
      pickFolder: async () => ({ uri: "content://f", name: "Music", kept: true }),
      access: async () => ({ read: true, write: true }),
      scan: async () => { // as the app reads them again: the size, date and picture of the last write
        const w = JSON.parse(localStorage.getItem("test.writes") || "[]");
        return { files: files.map((f) => { const cover = w.findLast((x) => x.name === f.name && x.cover)?.cover; return w.some((x) => x.name === f.name) ? { ...f, title: w.findLast((x) => x.name === f.name).title, size: 1234, modified: f.modified + w.length, cover: cover && `data:image/jpeg;base64,${cover}` } : f; }) };
      },
      forget: async () => {},
      writeTags: async ({ name, tags }) => {
        const w = JSON.parse(localStorage.getItem("test.writes") || "[]");
        w.push({ name, title: tags.title, cover: tags.cover });
        localStorage.setItem("test.writes", JSON.stringify(w));
        return { size: 1234 };
      },
    } } };
  }, [file("a.mp3", "First"), file("b.mp3", "Second")]);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.setDefaultTimeout(10000);
  const writes = () => p.evaluate(() => JSON.parse(localStorage.getItem("test.writes") || "[]"));
  const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 250) { if (await fn().catch(() => false)) return true; await sleep(250); } return false; };
  await p.goto(`${base}/#/settings`);
  await p.getByRole("button", { name: "Choose Folder" }).first().click();
  await sleep(1200);
  await p.goto(`${base}/#/library`);
  await p.reload();
  const title = p.getByRole("textbox", { name: "Title", exact: true });
  const edit = async (name) => {
    await p.getByRole("button", { name: `More actions for ${name}` }).first().click();
    await p.getByRole("button", { name: "Edit", exact: true }).click();
  };

  await edit("First");
  check(await until(async () => (await title.inputValue()) === "First"), "Edit opens the editor with the track's details");
  check(/^#\/library\/edit\/\d+$/.test(await p.evaluate(() => location.hash)), "at the track's own address");
  check(await until(async () => !(await p.getByRole("dialog").count())), "and the track's menu closes");
  check(await p.locator(".island").getByRole("button", { name: "Play", exact: true }).isVisible() && await p.getByText("Effects need an Ametone server.").isVisible(), "Import's phone editor: a play button and no effects");
  check(!(await p.getByRole("tablist", { name: "Editor sections" }).count()) && !(await p.getByRole("button", { name: "Back", exact: true }).count()), "the old editor is gone (no tabs, no back arrow)");
  check(await p.getByRole("button", { name: "Cancel" }).isVisible() && await p.getByRole("button", { name: "Save", exact: true }).isVisible(), "the bar has Cancel and Save");

  await title.fill("First Edited");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  check(await until(async () => (await p.evaluate(() => location.hash)) === "#/library"), "Save goes back to the library");
  check(await until(async () => (await writes()).some((w) => w.name === "a.mp3" && w.title === "First Edited")), "Save writes the details into the file", JSON.stringify(await writes()));
  check(await until(() => p.getByRole("button", { name: "More actions for First Edited" }).first().isVisible()), "the row shows the new title");

  await edit("Second");
  await until(async () => (await title.inputValue()) === "Second");
  await title.fill("Typed Only");
  await p.goBack();
  check(await until(async () => (await p.evaluate(() => location.hash)) === "#/library"), "Back leaves the editor");
  await edit("Second");
  check(await until(async () => (await title.inputValue()) === "Typed Only"), "Edit on the same track shows the typed change again (NAV-4)");
  await p.goBack();
  await edit("First Edited");
  const ask = p.getByRole("alertdialog").or(p.getByRole("dialog")).filter({ hasText: "Discard your changes?" });
  check(await until(() => ask.isVisible()), "Edit on another track asks first (NAV-6)");
  await ask.getByRole("button", { name: "Discard Changes" }).click();
  check(await until(async () => (await title.inputValue()) === "First Edited"), "and opens it after Discard Changes");

  const before = (await writes()).length;
  await title.fill("Never Saved");
  await p.getByRole("button", { name: "Cancel" }).click();
  check(await until(async () => (await p.evaluate(() => location.hash)) === "#/library"), "Cancel goes back to the library");
  await sleep(800);
  check((await writes()).length === before && !(await p.getByText("Never Saved").count()), "and writes nothing");
  await p.getByRole("button", { name: "Import", exact: true }).first().click().catch(() => {});
  await sleep(600);
  check(!(await title.count()) || (await title.inputValue()) !== "Never Saved", "Import's own page is not the editor afterwards");

  // Adjust: the file gets the square, and opened again it is the whole picture where it was left.
  const picture = await p.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 900, height: 300 }), x = c.getContext("2d");
    ["#f00", "#0f0", "#00f"].forEach((f, i) => { x.fillStyle = f; x.fillRect(i * 300, 0, 300, 300); });
    return c.toDataURL("image/png").split(",")[1];
  });
  const stage = p.locator("[data-adjust-stage] img");
  const adjust = async () => { await p.getByRole("button", { name: "Change cover" }).click(); await p.getByRole("menuitem", { name: "Adjust" }).click(); await stage.waitFor(); await sleep(300); };
  await p.goto(`${base}/#/library`);
  await edit("First Edited");
  await until(async () => (await title.inputValue()) === "First Edited");
  await p.locator('input[aria-label="Cover image file"]').setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from(picture, "base64") });
  await sleep(400);
  await adjust();
  const b = await p.locator("[data-adjust-stage]").boundingBox();
  await p.mouse.move(b.x + 100, b.y + 100);
  await p.mouse.down();
  await p.mouse.move(b.x + 100 + b.width * 1.5, b.y + 100, { steps: 5 });
  await p.mouse.up();
  await p.getByRole("button", { name: "Done", exact: true }).click();
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await until(async () => (await writes()).at(-1).cover);
  await sleep(600);
  const square = await p.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/jpeg;base64,${b64}`; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, (await writes()).at(-1).cover);
  check(square[0] === 300 && square[1] === 300, "Adjust writes the chosen square into the file", square);
  await p.goto(`${base}/#/library`);
  await p.reload();
  await edit("First Edited");
  await until(async () => (await title.inputValue()) === "First Edited");
  await adjust();
  const again = await stage.evaluate((e) => [e.naturalWidth, Math.round(new DOMMatrix(getComputedStyle(e).transform).e)]);
  check(again[0] === 900 && again[1] === 0, "and opened again, also after a restart, it is the whole picture where it was left", again);
  check(!errors.length, "no page errors", errors.join(" | "));
} finally {
  await browser.close();
  site.close();
}
finish();
