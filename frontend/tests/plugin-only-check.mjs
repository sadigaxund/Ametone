// A server without a library, used as its owner and their friends do (SET-50): the first start, Settings with Users, a
// user added by clicking, who signs in, imports a file and gets it back, and may change nothing on the server.
//
//   npm run build && node frontend/tests/plugin-only-check.mjs        (starts its own server on port 8747)
// Playwright as in preview-click-probe.mjs (PLAYWRIGHT=/abs/path/index.mjs). Needs ffmpeg. Exit code 1 when a check fails.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs");
const dir = mkdtempSync(join(tmpdir(), "ametone-plugin-only-"));
const env = { ...process.env, CACHE_DIRECTORY: join(dir, "cache"), AMETONE_SETUP_CODE: "TEST2345", AMETONE_NO_DEFAULT_PLUGINS: "1" };
for (const k of ["SAVE_DIRECTORY", "REMOTE_URLS", "AMETONE_AUTH", "AMETONE_PLUGINS"]) delete env[k];
const server = spawn("python3", [fileURLToPath(new URL("../../backend/main.py", import.meta.url)), "--host", "127.0.0.1", "--port", "8747"], { env, stdio: "ignore" });
const BASE = "http://127.0.0.1:8747";
let failed = 0;
const check = (ok, what, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : `  (${JSON.stringify(detail)})`}`); if (!ok) failed++; };
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  for (let i = 0; i < 60; i++) { if (await fetch(`${BASE}/config`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  const file = join(dir, "Tone.mp3");
  execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "sine=f=440:d=20", "-metadata", "title=Tone", "-metadata", "artist=Tester", file]);
  const open = async (phone) => {
    const ctx = await browser.newContext({ viewport: phone ? { width: 384, height: 832 } : { width: 1280, height: 900 }, hasTouch: phone, isMobile: phone, serviceWorkers: "block", acceptDownloads: true });
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.errors = [];
    p.on("pageerror", (e) => p.errors.push(e.message));
    await p.goto(BASE);
    await p.waitForTimeout(1500);
    return p;
  };
  const signIn = async (p, name, pw) => {
    await p.locator("input[autocomplete=username]").fill(name);
    await p.locator("input[autocomplete=current-password]").fill(pw);
    await p.keyboard.press("Enter");
    await p.waitForTimeout(2000);
  };
  const tabs = (p) => p.evaluate(() => [...document.querySelectorAll("[data-nav-list-item]")].filter((x) => x.closest("header")).map((x) => x.textContent || x.getAttribute("aria-label")));
  const settings = async (p) => { await p.evaluate(() => (location.hash = "#/settings")); await p.waitForTimeout(1200); };
  const sections = (p) => p.evaluate(() => [...document.querySelectorAll("[id^=settings-]")].map((x) => x.id.slice(9)));

  await fetch(`${BASE}/auth/setup`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "owner", password: "owner-pass-1", code: "TEST-2345" }) });
  const admin = await open(false);
  await signIn(admin, "owner", "owner-pass-1");
  check((await tabs(admin)).join() === "Import,Settings", "the admin has Import and Settings", await tabs(admin));
  await settings(admin);
  check((await sections(admin)).join() === "display,ambience,plugins,account", "Settings has only what applies without a library", await sections(admin));
  await admin.getByLabel("Username", { exact: true }).fill("friend");
  await admin.getByLabel("Password", { exact: true }).fill("friend-pass-1");
  await admin.getByRole("button", { name: "Add", exact: true }).click();
  await admin.waitForTimeout(1200);
  const users = await admin.evaluate(() => fetch("/auth/users").then((r) => r.json()));
  check(users.users.find((u) => u.name === "friend")?.role === "editor", "a user added in Settings is an Editor here", users);
  check(!admin.errors.length, "no page errors for the admin", admin.errors);

  for (const phone of [false, true]) {
    const where = phone ? "phone" : "computer";
    const p = await open(phone);
    await signIn(p, "friend", "friend-pass-1");
    await p.locator("input[type=file]").first().setInputFiles(file);
    await p.waitForTimeout(5000);
    const [got] = await Promise.all([
      p.waitForEvent("download", { timeout: 60000 }).catch(() => null),
      p.getByRole("button", { name: /^(Download|Save|Import)$/ }).last().click(),
    ]);
    const size = got ? statSync(await got.path()).size : 0;
    check(size > 50000, `${where}: the friend imports a file and gets it back (${got?.suggestedFilename()}, ${size} bytes)`);
    await settings(p);
    check((await sections(p)).includes("account") && !(await p.getByText("Add User", { exact: true }).count()), `${where}: they have Account, not Users`, await sections(p));
    const refused = await p.evaluate(() => Promise.all(["/auth/users", "/plugins/add"].map((u) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: '{"name":"x","password":"xxxxxxxxx","package":"x"}' }).then((r) => r.status))));
    check(refused.every((s) => s === 403), `${where}: the server refuses them users and plugins`, refused);
    check(!p.errors.length, `${where}: no page errors`, p.errors);
    await p.context().close();
  }
} catch (e) {
  check(false, "the test ran to its end", e.message.slice(0, 400));
} finally {
  await browser.close();
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all checks passed");
process.exit(failed ? 1 : 0);
