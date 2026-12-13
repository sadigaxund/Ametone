// What each role sees (docs/spec/roles.md, SET-45): signs in as a listener, an editor and an admin, on a server with a
// library, on one without, and on one that uses another server's, and compares the page with the tables.
// Usage: npm run build && node frontend/tests/roles-page-check.mjs   (starts its own servers)
import fs from "node:fs";
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const accounts = { AMETONE_AUTH: "", AMETONE_SETUP_CODE: "TEST2345" };
const servers = [];
const start = async (label, extra) => { const s = await startBackend(label, extra); servers.push(s); return s; };
const stop = async () => { for (const s of servers) await s.stop(); };
process.on("uncaughtException", (e) => { console.error(String(e).slice(0, 1200)); void stop().then(() => process.exit(1)); });

async function people(s) {
  const origin = { "content-type": "application/json", referer: `${s.base}/` };
  const call = async (url, body, cookie) => fetch(s.base + url, { method: "POST", headers: { ...origin, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const r = await call("/auth/setup", { name: "ada", password: "password-ada", code: "TEST-2345" });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  for (const [name, role] of [["lisa", "listener"], ["eddie", "editor"]]) await call("/auth/users", { name, password: `password-${name}`, role }, cookie);
  return cookie;
}

const lib = await start("roles", accounts);
await people(lib);
const token = (await (await fetch(`${lib.base}/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "ada", password: "password-ada", app: true }) })).json()).token;
const mp3 = path.join(lib.dir, "a.mp3");
tone(mp3, 2);
await lib.upload({ id: "t1", title: "Neon Rain", audio: mp3, token });
await lib.upload({ id: "t2", title: "Old One", audio: mp3, token });
const as = (method, url, body) => fetch(lib.base + url, { method, headers: { authorization: `Bearer ${token}`, ...(body instanceof FormData ? {} : { "content-type": "application/json" }) }, body: body instanceof FormData ? body : body && JSON.stringify(body) }).then((r) => r.json());
const all = (await as("GET", "/library")).items;
await as("DELETE", `/library/${all.find((t) => t.title === "Old One").id}`);
const form = new FormData(), other = path.join(lib.dir, "b.mp3");
tone(other, 4, 700);
form.set("files", new Blob([fs.readFileSync(other)]), "mystery.mp3");
form.set("later", "true");
await as("POST", "/library/import", form);
const bare = await start("roles-bare", { ...accounts, SAVE_DIRECTORY: undefined });
await people(bare);
const open = await start("roles-owner");
const client = await start("roles-client", { ...accounts, SAVE_DIRECTORY: undefined, REMOTE_URLS: open.base });
await people(client);

const browser = await chromium.launch({ args: ["--mute-audio"] });
async function signedIn(s, name, viewport) {
  const ctx = await newContext(browser, { viewport });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.refused = [];
  page.on("response", (r) => { if (r.status() === 403) page.refused.push(new URL(r.url()).pathname); });
  await page.goto(s.base);
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Password").fill(`password-${name}`);
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.getByRole("navigation", { name: "Main" }).waitFor();
  await sleep(700);
  return { page, close: () => ctx.close() };
}
const tabs = (page) => page.getByRole("navigation", { name: "Main" }).getByRole("link").evaluateAll((e) => e.map((x) => x.getAttribute("aria-label")));
const sections = async (page) => {
  await page.evaluate(() => { location.hash = "#/settings"; });
  await page.locator("#settings-display").waitFor();
  await sleep(700);
  return page.locator("[id^=settings-]").evaluateAll((e) => e.map((x) => x.id.slice(9)));
};
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const EVERYONE = ["display", "ambience", "playback", "library", "storage", "account"], ADMIN = ["server", "sharing", "plugins"];
const WHO = { listener: "lisa", editor: "eddie", admin: "ada" };

for (const viewport of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
  const phone = viewport.width < 700;
  for (const [role, name] of Object.entries(WHO)) {
    const is = (m) => `${phone ? "phone" : "computer"}, ${role}: ${m}`;
    const { page, close } = await signedIn(lib, name, viewport);
    await page.evaluate(() => { location.hash = "#/library"; });
    if (phone) { await page.locator(".sources-toggle button").first().click(); await sleep(400); }
    const nav = page.locator("nav[aria-label='Library sources']");
    await nav.getByText("Browse").waitFor();
    await sleep(500);
    const edits = role !== "listener";
    const t = await tabs(page);
    check(same(t, [...(edits ? ["Import"] : []), "Library", "Stats", "Settings"]), is(`tabs ${t}`));
    check((await nav.getByText("Trash").count()) === (edits ? 1 : 0), is(`Trash ${edits ? "is there" : "is not shown"}`));
    check((await nav.getByText("Unresolved").count()) === (edits ? 1 : 0), is(`Unresolved ${edits ? "is there" : "is not shown"}`));
    for (const place of ["trash", "unresolved"]) {
      await page.evaluate((p) => { location.hash = `#/library/${p}`; }, place);
      await sleep(500);
      const at = await page.evaluate(() => location.hash);
      check(edits ? at.endsWith(place) : at === "#/library", is(`the address of ${place} ${edits ? "opens it" : "goes to the Library"} (${at})`));
    }
    const got = await sections(page);
    check(same(got, [...EVERYONE, ...(role === "admin" ? ADMIN : [])]), is(`Settings: ${got}`));
    check((await page.getByText("Tag Separator").count()) === (role === "admin" ? 1 : 0), is("Tag Separator"));
    check((await page.getByText("Users", { exact: true }).count() > 0) === (role === "admin"), is("Users"));
    check((await page.getByText("Only an admin").count()) === 0, is("nothing says that only an admin can change it"));
    check(page.refused.length === 0, is(`the page asks for nothing it is refused (${page.refused})`));
    await close();
  }
}

// Without a library.
{
  const { page, close } = await signedIn(bare, "lisa", { width: 1280, height: 860 });
  check(same(await tabs(page), ["Settings"]), `no library, listener: only Settings (${await tabs(page)})`);
  await page.evaluate(() => { location.hash = "#/import"; });
  check(await page.getByText("This server has no music library to listen to.").isVisible(), "no library, listener: one sentence instead of an empty page");
  const got = await sections(page);
  check(!got.includes("plugins"), `no library, listener: no Plugins (${got})`);
  await close();
  const e = await signedIn(bare, "eddie", { width: 1280, height: 860 });
  check(same(await tabs(e.page), ["Import", "Settings"]), "no library, editor: Import");
  await e.close();
}

// On a server that uses another one's library: your role there counts, and where that library is, is its admins'.
for (const [role, name] of Object.entries(WHO)) {
  const { page, close } = await signedIn(client, name, { width: 1280, height: 860 });
  const t = await tabs(page);
  check(t.includes("Import") === (role !== "listener"), `client server, ${role}: tabs ${t}`);
  await sections(page);
  check((await page.getByText("Servers", { exact: true }).count() > 0) === (role === "admin"), `client server, ${role}: Servers`);
  await close();
}
await browser.close();
finish(stop);
