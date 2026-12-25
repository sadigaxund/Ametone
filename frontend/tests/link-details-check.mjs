// IMP-76: every detail a link's source knows, in the editor and in an import of several; a source item the library has
// whole is not imported again. A stand-in plugin. Usage: AMETONE_PYTHON=<python> node frontend/tests/link-details-check.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const site = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-plugin-"));
fs.mkdirSync(path.join(site, "ametone_guard-1.0.dist-info"));
fs.writeFileSync(path.join(site, "ametone_guard-1.0.dist-info", "METADATA"), "Metadata-Version: 2.1\nName: ametone-guard\nVersion: 1.0\n");
fs.writeFileSync(path.join(site, "ametone_guard-1.0.dist-info", "entry_points.txt"), "[ametone.sources]\nguard = ametone_guard:Source\n");
fs.writeFileSync(path.join(site, "ametone_guard.py"), `
import math, os, struct, wave
class Source:
    api, id, name, hint = 1, "guard", "Guard", "Paste a link"
    def item_id(self, url):
        if "guard.test/track/" not in url:
            return None
        return "g-" + url.split("/track/")[1]
    def is_list(self, url):
        return ("/list" in url) if "guard.test" in url else None
    def _row(self, n):
        return {"id": f"g-{n}", "url": f"https://guard.test/track/{n}", "title": f"Song {n}", "author": "Earth, Wind & Fire", "duration": 3}
    def info(self, url):
        n = url.split("/track/")[1]
        if n == "9":  # a plain video: its channel is the one artist
            return {"title": "Song 9", "author": "Some Channel, Ltd", "duration": 3, "upload_date": "20200101"}
        return {"title": f"Song {n}", "author": "Earth, Wind & Fire, Guest", "artists": ["Earth, Wind & Fire", "Guest"],
                "album": "The Album" + (" (Deluxe)" if os.path.exists(os.path.join(os.path.dirname(__file__), "fuller")) else ""), "track": int(n), "duration": 3, "upload_date": "19780101"}
    def items(self, url):
        return [self._row(n) for n in ("2", "9")] if "/list" in url else None
    def fetch(self, url, dest_dir, item_id, progress):
        out = os.path.join(dest_dir, item_id + ".wav")
        with wave.open(out, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
            w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(i / 10))) for i in range(22050 * 3)))
        progress(100)
        return out
`);
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("link-details", { PYTHONPATH: site });
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const browser = await chromium.launch({ args: ["--mute-audio"] });
const p = await (await newContext(browser, { viewport: { width: 1280, height: 900 }, serviceWorkers: "block" })).newPage();
const paste = async (link) => {
  await p.goto("about:blank");
  await p.goto(`${srv.base}/#/import`);
  const field = p.getByPlaceholder("Paste a link");
  await field.waitFor();
  await field.fill(link);
  await field.press("Enter");
};
const library = async () => (await (await fetch(`${srv.base}/library`)).json()).items ?? [];

// The editor
await paste("https://guard.test/track/1");
const title = p.getByRole("textbox", { name: "Title", exact: true });
await title.waitFor();
for (let i = 0; i < 40 && (await title.inputValue()) !== "Song 1"; i++) await sleep(100);
const exact = (t) => p.getByText(t, { exact: true }).count();
check((await exact("Earth, Wind & Fire")) > 0 && (await exact("Guest")) > 0, "the editor has each artist the plugin names");
check((await exact("Earth")) === 0 && (await exact("Wind & Fire")) === 0, "a name with a comma stays whole");
const values = await p.locator("input").evaluateAll((els) => els.map((e) => e.value));
check((await exact("The Album")) > 0, "the album is filled in");
check(values.includes("1978"), "the year is the year of upload_date");
const track = values.indexOf("Track");
check(track >= 0 && values.includes("1"), "the track number is in the Track tag", values.join("|"));

// A tag field lists suggestions only while something is typed, so a click below it reaches that field.
{
  // Genre has built-in suggestions, so the old way opened its list on focus.
  await p.getByRole("combobox", { name: /Genre/ }).first().click();
  await sleep(600);
  check(!(await p.getByRole("listbox").isVisible()), "a focused tag field opens no list until something is typed");
  const below = p.getByRole("combobox", { name: "Tag key" }).first();
  await below.click();
  check(await below.evaluate((el) => el === document.activeElement), "a click on the field below reaches it");
}

// A tap on an empty tag row below the real ones adds one, with the cursor in its name.
{
  const keys = p.locator('section[aria-label="Custom tags"] input[aria-label="Tag key"]');
  const n = await keys.count();
  const filler = p.locator("[data-filler]");
  if (await filler.isVisible()) {
    await filler.click({ position: { x: 40, y: 10 } });
    await sleep(200);
    check((await keys.count()) === n + 1, "a tap on an empty tag row adds a row", `${n} -> ${await keys.count()}`);
    check(await keys.last().evaluate((el) => el === document.activeElement), "and the cursor is in its name");
  } else check(false, "the empty tag rows show on a computer");
}

// An import of several
const pickAll = async () => {
  await paste("https://guard.test/list");
  await p.getByText("Song 2", { exact: true }).waitFor({ timeout: 8000 });
  await p.getByText("Song 2", { exact: true }).click({ modifiers: ["Control"] });
  await p.getByText("Song 9", { exact: true }).click({ modifiers: ["Control"] });
  const bar = p.locator('[role=toolbar][aria-label="Selected results"]');
  await bar.getByRole("button", { name: /Actions/ }).click();
  await p.getByRole("menuitem", { name: "Add", exact: true }).click();
};
await pickAll();
await p.getByText("Added 2 tracks to your library", { exact: true }).waitFor({ timeout: 30000 });
const items = await library();
const two = items.find((t) => t.title === "Song 2");
const nine = items.find((t) => t.title === "Song 9");
check(two && JSON.stringify(two.artists) === JSON.stringify(["Earth, Wind & Fire", "Guest"]), "several: the artists as a list", JSON.stringify(two));
check(two?.album === "The Album", "several: the album", two?.album);
const detail = await (await fetch(`${srv.base}/library/${two?.id}`)).json();
check(detail.custom_fields?.Track === "2", "several: the track number");
check(nine && JSON.stringify(nine.artists) === JSON.stringify(["Some Channel, Ltd"]), "a source without artists: its author is one artist", JSON.stringify(nine?.artists));

// The same source items again, now with a fuller name (another track id): left alone
fs.writeFileSync(path.join(site, "fuller"), "");
const before = (await library()).length;
await pickAll();
await p.getByText("Nothing new to add, all are in the library").waitFor({ timeout: 30000 }).then(() => check(true, "importing them again adds nothing"), () => check(false, "importing them again adds nothing"));
check((await library()).length === before, "and the library keeps its count");

// Add To: a playlist that holds the track says so, one that does not is offered.
{
  const post = (u, b) => fetch(`${srv.base}${u}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());
  const song = (await library()).find((t) => t.title === "Song 2");
  const has = await post("/playlists", { name: "Has It", kind: "manual" });
  await post("/playlists", { name: "Empty One", kind: "manual" });
  await post(`/playlists/${has.id}/tracks`, { track_id: song.track_id });
  await p.goto(`${srv.base}/#/library`);
  await p.getByRole("button", { name: "More actions for Song 2" }).click();
  await p.getByRole("menuitem", { name: /Add To/ }).hover();
  const full = p.getByRole("menuitem", { name: /Has It/ });
  await full.waitFor({ timeout: 5000 });
  await sleep(500);
  check((await full.getByLabel("Already in it").count()) === 1 && (await full.getAttribute("aria-disabled")) === "true", "a playlist that holds the track says Already in it");
  check(!(await p.getByRole("menuitem", { name: /Empty One/ }).innerText()).includes("Already"), "one that does not is offered");
}

// The full player: an artist opens their Browse page and the player closes.
{
  await p.goto("about:blank");
  await p.goto(`${srv.base}/#/library`);
  await p.getByText("Song 9", { exact: true }).click();
  await p.getByRole("button", { name: "Open Player" }).first().click();
  const artist = p.getByRole("button", { name: "Open Some Channel, Ltd" });
  await artist.waitFor({ timeout: 5000 });
  await artist.click();
  await sleep(1200);
  check(decodeURIComponent(await p.evaluate(() => location.hash)) === "#/library/browse/artist/Some Channel, Ltd", "an artist in the full player opens their Browse page", await p.evaluate(() => location.hash));
  check(!(await p.locator(".full-player").isVisible()), "and the player closes");
  await p.goBack();
  await sleep(500);
  check(!(await p.locator(".full-player").isVisible()) && (await p.evaluate(() => location.hash)) === "#/library", "Back goes to the page before, not the player", await p.evaluate(() => location.hash));
}
{
  await p.getByRole("button", { name: /^Song 2/ }).first().click();
  await p.getByRole("button", { name: "Open Player" }).first().click();
  await p.getByRole("button", { name: "Artists: Earth, Wind & Fire, Guest" }).click();
  await p.getByRole("menuitem", { name: "Guest" }).click();
  await sleep(500);
  check(decodeURIComponent(await p.evaluate(() => location.hash)) === "#/library/browse/artist/Guest", "several artists: a menu of them, each opens its page");
}

await browser.close();
fs.rmSync(site, { recursive: true, force: true });
finish(srv.stop);
