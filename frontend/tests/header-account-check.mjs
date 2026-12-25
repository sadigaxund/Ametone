// SET-22: the account is in Settings, not in the header; in an app that uses another server's library too.
// Usage: AMETONE_PYTHON=<python> node frontend/tests/header-account-check.mjs [folder for screenshots]
import path from "node:path";
import { loadPlaywright, newContext, reporter, sleep, startBackend } from "./guard-lib.mjs";

const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const out = process.argv[2];
const owner = await startBackend("owner", { AMETONE_AUTH: "", AMETONE_SETUP_CODE: "TEST2345" });
const post = async (base, url, body, headers = {}) => (await fetch(base + url, { method: body.method ?? "POST", headers: { "content-type": "application/json", referer: `${base}/`, ...headers }, body: JSON.stringify(body) })).json();
const made = await post(owner.base, "/auth/setup", { name: "Tester", password: "a-long-password", code: "TEST2345", app: true });
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
await fetch(`${owner.base}/auth/picture`, { method: "PUT", headers: { "content-type": "application/json", authorization: `Bearer ${made.token}` }, body: JSON.stringify({ cover_base64: png }) });
const app = await startBackend("app", { SAVE_DIRECTORY: undefined, REMOTE_URLS: owner.base });
process.on("uncaughtException", async (e) => { console.error(e); await Promise.all([owner.stop(), app.stop()]); process.exit(1); });
await post(app.base, "/remote/signin", { name: "Tester", password: "a-long-password" });
const browser = await chromium.launch();
for (const [width, height] of [[1280, 800], [390, 844]]) {
  const ctx = await newContext(browser, { viewport: { width, height }, serviceWorkers: "block" });
  await ctx.addCookies([{ name: "ametone_session", value: made.token, url: owner.base }]);
  const p = await ctx.newPage();
  await p.goto(`${owner.base}/#/settings`);
  const photo = p.locator("#settings-account img").first();
  check(await photo.waitFor({ timeout: 9000 }).then(() => photo.evaluate((e) => e.naturalWidth > 0), () => false), `${width} px: Settings, Account has the photo`);
  check(await p.locator("[data-topbar] img").count() === 0 && await p.locator("[data-topbar]").getByRole("button", { name: /Account/ }).count() === 0, "  and the header does not");
  if (out) await p.screenshot({ path: path.join(out, `account-${width}.png`) });
  if (width < 500) {
    await p.goto(`${app.base}/#/settings`);
    const leave = p.getByRole("button", { name: "Sign Out" }).first();
    check(await leave.waitFor({ timeout: 9000 }).then(() => true, () => false), "an app on that server's library has its Sign Out in Settings");
    await leave.click();
    check(await leave.waitFor({ state: "detached", timeout: 9000 }).then(() => true, () => false), "Sign Out ends the sign-in at that server");
  }
  await ctx.close();
}
check((await fetch(`${app.base}/users/someone-else/picture`, { headers: { referer: `${app.base}/` } })).status !== 200, "no other account's picture is passed on");
await browser.close();
finish(() => Promise.all([owner.stop(), app.stop()]));
