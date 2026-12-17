// IMP-80, IMP-26, IMP-21: Import's search, New, the overwrite question, keys and the effect defaults, with a stand-in plugin.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/import-review-check.mjs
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
    api, id, name, hint = 1, "guard", "Guard", "Paste a link or search"
    def item_id(self, url):
        return "g-" + url.split("/track/")[1] if "guard.test/track/" in url else None
    def info(self, url):
        n = url.split("/track/")[1]
        return {"title": "Song " + n, "author": "Someone", "duration": 4}
    def search(self, q, limit):
        if q == "nothing":
            return []
        return [{"id": f"g-{i}", "url": f"https://guard.test/track/{i}", "title": f"Song {i}", "author": "Someone", "duration": 4} for i in (1, 2)]
    def fetch(self, url, dest_dir, item_id, progress):
        out = os.path.join(dest_dir, item_id + ".wav")
        with wave.open(out, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
            w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(i / 10))) for i in range(22050 * 4)))
        progress(100)
        return out
`);
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const srv = await startBackend("import-review", { PYTHONPATH: site });
process.on("uncaughtException", async (e) => { console.error(e); await srv.stop(); process.exit(1); });
const browser = await chromium.launch({ args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const p = await (await newContext(browser, { viewport: { width: 1280, height: 900 }, serviceWorkers: "block" })).newPage();
await p.goto(`${srv.base}/#/import`);
const field = p.getByPlaceholder("Paste a link or search");
await field.waitFor();
const files = p.getByRole("heading", { name: "Files" });

// Search: no results said in the page; an emptied field brings Files back
await field.fill("nothing");
await field.press("Enter");
check(await p.getByText("No results for “nothing”").waitFor({ timeout: 8000 }).then(() => true, () => false), "a search without results says so in the page");
check(!(await files.isVisible()), "Files hide during a search");
await field.fill("");
check(await files.isVisible(), "an emptied search field brings Files back");

// New keeps the search and its results
await field.fill("song");
await field.press("Enter");
await p.getByText("Song 2", { exact: true }).waitFor({ timeout: 8000 });
await p.getByText("Song 1", { exact: true }).click();
const title = p.getByRole("textbox", { name: "Title", exact: true });
await title.waitFor();
for (let i = 0; i < 40 && (await title.inputValue()) !== "Song 1"; i++) await sleep(100);
await p.getByRole("button", { name: "New", exact: true }).click();
check(await p.getByText("Song 2", { exact: true }).isVisible() && (await field.inputValue()) === "song", "New keeps the search and its results");

// Effects: Loudness off by default, nothing marked, "No effects" not a tab stop
await p.getByText("Song 1", { exact: true }).click();
await title.waitFor();
for (let i = 0; i < 40 && (await title.inputValue()) !== "Song 1"; i++) await sleep(100);
check(await p.getByText("No effects", { exact: true }).isVisible(), "a fresh editor has no effects");
check((await p.getByRole("img", { name: "No effects" }).getAttribute("tabindex")) === null, "\"No effects\" is not a tab stop");
check((await p.getByRole("button", { name: /Turn Output (on|off)/ }).count()) === 0, "Output has no mark at its defaults");
await p.getByRole("tab", { name: /Output/ }).click();
const loud = p.locator('[aria-label="Loudness"]');
check((await loud.locator("label:has(input:checked)").innerText()).trim() === "Off", "Loudness is Off by default");
check(await p.getByText("Audio Effects", { exact: true }).isVisible(), "the card's title is in Title Case");
await loud.locator("label", { hasText: "Normal" }).click();
check(await p.getByText("Loudness: Normal", { exact: true }).isVisible(), "Loudness on shows as a pill");
check((await p.getByRole("button", { name: /Turn Output off/ }).count()) === 1, "and marks Output");
await p.getByRole("button", { name: "Turn off Loudness: Normal" }).click();
check((await loud.locator("label:has(input:checked)").innerText()).trim() === "Off", "its × sets it back to Off");

// Keys: Space plays the preview (focus outside controls), Ctrl+S saves
await p.locator("body").click({ position: { x: 5, y: 5 } });
await p.evaluate(() => document.activeElement?.blur?.());
await p.keyboard.press("Space");
check(await p.getByRole("button", { name: /Pause preview|Stop loading/ }).waitFor({ timeout: 8000 }).then(() => true, () => false), "Space plays the preview");
await p.keyboard.press("Space");
await p.keyboard.press("Control+s");
check(await p.getByText("Saved ✓").waitFor({ timeout: 30000 }).then(() => true, () => false), "Ctrl+S saves");
check(await p.getByTestId("save-status").evaluate((el) => el.className.includes("text-success")), "\"Saved ✓\" in the success colour");

// Saving the same again: the question comes before any progress
await sleep(4500);
await p.keyboard.press("Control+s");
const dialog = p.getByRole("alertdialog").or(p.getByRole("dialog"));
await dialog.waitFor({ timeout: 8000 });
check((await p.getByTestId("save-status").innerText()).trim() === "", "the overwrite question comes before any progress");
await dialog.getByRole("button", { name: "Cancel" }).click();

await browser.close();
fs.rmSync(site, { recursive: true, force: true });
finish(srv.stop);
