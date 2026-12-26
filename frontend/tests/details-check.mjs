// LIB-75, LIB-76: Search Details for one song (from its menu, from the Metadata card) and for several, and History, on a
// phone and a computer; the sources are a stand-in (backend/tests/details_sources.py).
// Usage: AMETONE_PYTHON=<python> node frontend/tests/details-check.mjs   (a fresh `npm run build`)
import { spawn } from "node:child_process";
import path from "node:path";
import { loadPlaywright, newContext, REPO, reporter, sleep, startBackend, tone, until } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const port = 20000 + Math.floor(Math.random() * 20000), at = `http://127.0.0.1:${port}`;
const stand = spawn(process.env.AMETONE_PYTHON || "python3", [path.join(REPO, "backend/tests/details_sources.py"), String(port), "4"], { stdio: "ignore" });
process.on("exit", () => stand.kill());
const srv = await startBackend("details", { AMETONE_DETAILS_MB: `${at}/mb/`, AMETONE_DETAILS_CAA: `${at}/caa/`, AMETONE_DETAILS_WD: `${at}/wd`, AMETONE_DETAILS_SPEED: "0.3" });
const mp3 = path.join(srv.dir, "a.mp3");
tone(mp3, 4);
const NAMES = ["Alpha", "Beta", "Longer Gamma", "Unknown Delta"];
for (const who of ["phone", "computer"]) for (const n of NAMES) await srv.upload({ id: `${n}-${who}`.replace(/ /g, ""), title: `${n} ${who}`, artist: "Iris Malo", audio: mp3 });
const items = await srv.items();
const idOf = (t) => items.find((i) => i.title === t).id;
const track = async (t) => (await fetch(`${srv.base}/library/${idOf(t)}`)).json();
for (const it of items) await srv.api("PATCH", `/library/${it.id}`, { genres: ["Rock"], year: "1994", custom_tags: [{ key: "Record Label", value: "Mine" }] });
const src = path.join(srv.dir, "src.mp3");
tone(src, 30);
await srv.upload({ id: "sound", title: "Sound", artist: "Iris Malo", audio: src, original: src });
const sound = (await srv.items()).find((i) => i.title === "Sound").id;
await srv.api("POST", `/library/${sound}/reprocess`, { fx: { speed: 1.25, normalize: true }, start_time: 5, end_time: 20 });
const browser = await chromium.launch({ args: ["--mute-audio"] });

async function run(phone) {
  const tag = phone ? "phone" : "computer", a = `Alpha ${tag}`, b = `Beta ${tag}`;
  const ctx = await newContext(browser, phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" } : { viewport: { width: 1280, height: 850 }, serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("ametone.shared", "off"));
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(String(e)));
  const win = p.getByRole("dialog").filter({ has: p.locator("form, [role=tab]") }), row = (f) => win.locator(`[data-detail="${f}"]`), text = async (f) => (await row(f).innerText()).replace(/\s+/g, " ");
  const button = (name, exact = true) => win.getByRole("button", { name, exact });
  const found = async () => { await win.getByText("3 sources", { exact: true }).waitFor(); await sleep(300); };
  const mode = async (name) => { await win.getByRole("button", { name: /^(Fill Empty|Fill and Add|Replace)$/ }).click(); await p.getByRole("menuitem", { name: new RegExp(`^${name}`) }).click(); await sleep(300); };
  const box = () => win.evaluate((d) => { const r = d.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)].join(); });
  /** The row's menu; in view first, since a list closes when the page scrolls. */
  const dots = async (of) => { const d = p.getByRole("button", { name: `More actions for ${of}` }); await d.scrollIntoViewIfNeeded(); await sleep(400); await d.click(); };
  /** Esc closes a message on screen first, then the window. */
  const shut = () => until(async () => { if (await win.count() === 0) return true; await p.keyboard.press("Escape"); await sleep(400); return false; });
  const pick = async (what) => p.getByRole(phone ? "button" : "menuitem", { name: what, exact: true }).click();

  // ---- one song, from its menu
  await p.goto(`${srv.base}/#/library/all`);
  await dots(a);
  await pick("Search Details");
  await win.getByText(/of 3 sources/).waitFor();
  await sleep(400);
  const before = await box();
  await found();
  check(before === await box(), `${tag}: the window keeps its size while it searches (${before})`);
  check(/Same as yours/.test(await text("Title")) && /Yours: 1994/.test(await text("Year")) && /Fills/.test(await text("Cover")) && /Fills/.test(await text("Composer")), `${tag}: Fill Empty ticks only what is empty`);
  check(/Record Label/.test(await text("Label")), `${tag}: a tag has the library's own name (${await text("Label")})`);
  const n0 = await button(/^Save \d+$/).innerText();
  await mode("Fill and Add");
  check(/Adds to Rock/.test(await text("Genre")) && /Adds to Mine/.test(await text("Label")) && /Yours: 1994/.test(await text("Year")), `${tag}: Fill and Add adds to lists only`);
  await mode("Replace");
  check(/Replaces 1994/.test(await text("Year")) && /Replaces Rock/.test(await text("Genre")), `${tag}: Replace takes the sources'`);
  await mode("Fill Empty");
  check(await button(/^Save \d+$/).innerText() === n0, `${tag}: and back (${n0})`);
  await row("Year").getByRole("button", { name: "Use Year" }).click();
  check(/Replaces 1994/.test(await text("Year")) && await button(/^Save \d+$/).innerText() === `Save ${+n0.slice(5) + 1}`, `${tag}: + takes one more`);
  await button("Fill Empty").click();
  await p.getByRole("menu").waitFor();
  await p.keyboard.press("Escape");
  await sleep(200);
  check(await win.count() === 1, `${tag}: Esc closes a list, not the window`);
  await win.locator("[data-match]").click();
  await p.getByRole("menuitem", { name: /Second Album/ }).click();
  await found();
  check(/Second Album/.test(await win.locator("[data-match]").innerText()), `${tag}: another match`);
  const inside = await win.evaluate((d) => [...d.querySelectorAll("[data-detail], [data-match], form")].every((e) => { const r = e.getBoundingClientRect(), w = d.getBoundingClientRect(); return r.left >= w.left && r.right <= w.right && e.scrollWidth <= e.clientWidth + 1; }));
  check(inside, `${tag}: nothing sticks out`);
  await win.getByRole("textbox", { name: "Search for" }).fill("Unknown thing");
  await button("Search").click();
  await win.getByText("Nothing Found").waitFor();
  check(before === await box() && await button("Save").isDisabled(), `${tag}: Nothing Found in the same window, Save greyed`);
  await win.getByRole("textbox", { name: "Search for" }).fill(a);
  await button("Search").click();
  await found();
  await button(/^Save \d+$/).click();
  check(await until(async () => (await win.count()) === 0), `${tag}: Save closes it`);
  const t = await track(a);
  check(t.custom_fields.Composer && String(t.year) === "1994" && t.genres[0] === "Rock", `${tag}: saved: ${JSON.stringify(t.custom_fields)}, the rest stays`);

  // ---- the Metadata card
  await p.goto(`${srv.base}/#/library/edit/${idOf(a)}`);
  const card = p.locator('[data-card="metadata"]'), S = card.getByRole("button", { name: "Search", exact: true }), H = card.getByRole("button", { name: "History", exact: true });
  await S.waitFor();
  await until(async () => (await card.locator("input").first().inputValue().catch(() => "")) === a);
  const [s, h] = [await S.boundingBox(), await H.boundingBox()];
  check(Math.abs(s.y - h.y) < 0.6 && Math.abs(s.height - h.height) < 0.6 && Math.abs(h.width - h.height) < 0.6, `${tag}: Search and History are equally high (${s.height}, ${h.height})`);
  await S.click();
  const early = await until(() => win.evaluate((d) => (/\d of 3 sources/.test(d.innerText) && /Found Album/.test(d.querySelector('[data-detail="Album"]')?.innerText ?? "") ? "yes" : "")));
  check(early, `${tag}: what the first source knows shows while the others are asked`);
  await found();
  await row("Year").getByRole("button", { name: "Use Year" }).click();
  const chosen = await button(/^Use \d+$/).innerText();
  await shut();
  await S.click();
  await win.waitFor();
  await sleep(100);
  check(await win.getByText("3 sources", { exact: true }).count() === 1 && await button(/^Use \d+$/).innerText() === chosen, `${tag}: closed and opened again: the answers and the choices are still there`);
  for (const t of ["History", "Search"]) { await win.getByRole("tab", { name: t }).click(); await sleep(300); check(before === await box(), `${tag}: ${t} is as tall`); }
  await button(/^Use \d+$/).click();
  await until(async () => (await win.count()) === 0);
  const year = card.getByLabel("Year", { exact: true });
  check(await year.inputValue() === "2001" && String((await track(a)).year) === "1994", `${tag}: Use fills the card, saves nothing`);
  await p.getByRole("button", { name: "Save", exact: true }).last().click();
  check(await until(async () => String((await track(a)).year) === "2001"), `${tag}: the editor's Save saves it`);

  await until(async () => !p.url().includes("/edit/"));
  await sleep(300);

  await p.goto(`${srv.base}/#/library/edit/${idOf(a)}`);
  await S.click();
  check(await until(async () => (await win.getByText(/\d of 3 sources/).count()) === 1, 3000), `${tag}: after Save the next edit searches anew`);
  await shut();

  // ---- History
  await p.goto(`${srv.base}/#/library/edit/${idOf(a)}`);
  await H.waitFor();
  await until(async () => (await year.inputValue().catch(() => "")) === "2001");
  await H.click();
  const hist = win.locator('[data-history="year"]').first();
  await hist.waitFor();
  check(/1994\s+2001/.test((await hist.innerText()).replace(/\s+/g, " ")), `${tag}: History has old and new`);
  await hist.getByRole("button").click();
  check(await until(() => hist.getByRole("button").isDisabled()) && await win.count() === 1, `${tag}: the arrow turns into a tick, the window stays`);
  await shut();
  check(await year.inputValue() === "1994" && String((await track(a)).year) === "2001", `${tag}: the old value is in the card, not saved`);
  await p.getByRole("button", { name: "Cancel", exact: true }).last().click();
  await sleep(300);
  const leave = p.getByRole("alertdialog").getByRole("button").last();
  if (await leave.count()) await leave.click();

  // ---- History from the song's menu saves by itself
  await p.goto(`${srv.base}/#/library/all`);
  await dots(a);
  await pick("Search Details");
  await win.getByRole("tab", { name: "History" }).click();
  await hist.waitFor();
  await hist.getByRole("button").click();
  await button("Save 1").click();
  check(await until(async () => String((await track(a)).year) === "1994"), `${tag}: brought back from the menu's window`);

  // ---- several songs
  await until(async () => (await win.count()) === 0);
  await dots(a);
  await pick("Select");
  for (const n of [b, `Longer Gamma ${tag}`, `Unknown Delta ${tag}`]) await p.getByText(n, { exact: true }).first().click();
  await p.getByRole("button", { name: "Actions", exact: true }).click();
  await pick("Search Details");
  await win.getByText("4 songs searched", { exact: true }).waitFor({ timeout: 30000 });
  const tabs = (await win.getByRole("tab").allInnerTexts()).map((x) => x.trim());
  check(tabs.join() === "Good 2,Check 1,Not Found 1", `${tag}: sorted: ${tabs}`);
  const size = await box();
  await win.getByRole("tab", { name: /Check/ }).click();
  check(/The match is 30 seconds longer/.test(await win.innerText()) && size === await box(), `${tag}: Check says why, the window keeps its size`);
  await win.getByRole("tab", { name: /Good/ }).click();
  await win.getByRole("button", { name: `Open ${b}` }).click();
  await row("Year").getByRole("button", { name: "Use Year" }).click();
  await button(/^Use \d+$/).click();
  await win.getByRole("tab").first().waitFor();
  await shut();
  const pill = p.getByRole("button", { name: /Songs Searched/ });
  check(await pill.count() === 1, `${tag}: the pill waits for Save or Discard`);
  await p.reload();
  await pill.waitFor();
  await pill.click();
  await win.getByRole("button", { name: /^Save \d+$/ }).waitFor();
  check(String((await track(b)).year) === "1994", `${tag}: nothing saved so far, also after a reload`);
  await win.getByRole("checkbox", { name: a, exact: true }).click();
  await button("Save 1").click();
  check(await until(async () => String((await track(b)).year) === "2001") && await until(async () => (await pill.count()) === 0), `${tag}: Save takes the ticked song with its own choice, the pill goes`);

  // ---- the cut and the effects, in the editor
  await p.goto(`${srv.base}/#/library/edit/${sound}`);
  const from = p.getByRole("textbox", { name: "Trim start" }), to = p.getByRole("textbox", { name: "Trim end" }), speed = () => p.getByRole("group", { name: "Active effects" }).getByText("1.25×").count();
  await until(async () => (await from.inputValue().catch(() => "")) === "0:05" && (await speed()) > 0);
  await H.click();
  await win.locator('[data-history="cut"]').waitFor();
  const said = (await win.innerText()).replace(/\s+/g, " ");
  check(/Cut Whole Track 0:05 – 0:20/.test(said) && /Effects Loudness.* 1.25×/.test(said), `${tag}: the cut and the effects are in words (${said.slice(-90)})`);
  await win.getByRole("button", { name: "Bring back everything from before this save" }).click();
  await sleep(400);
  await shut();
  check(await until(async () => `${await from.inputValue()}-${await to.inputValue()}` === "0:00-0:30" && (await speed()) === 0), `${tag}: both are back in the editor (${await from.inputValue()}-${await to.inputValue()}, ${await speed()})`);
  check(errors.length === 0, `${tag}: no errors ${errors.slice(0, 2)}`);
  await ctx.close();
}

try {
  await run(true);
  await run(false);
} catch (e) {
  check(false, `stopped: ${String(e).slice(0, 500)}`);
}
finish(async () => { await browser.close(); await srv.stop(); });
