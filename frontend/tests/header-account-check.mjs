// SET-22: the account's picture in the header, also in an app that uses another server's library (the account is there).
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
  const p = await (await newContext(browser, { viewport: { width, height }, serviceWorkers: "block" })).newPage();
  await p.goto(`${app.base}/#/library/all`);
  const me = p.getByRole("button", { name: "Account: Tester" });
  check(await me.waitFor({ timeout: 9000 }).then(() => true, () => false), `${width} px: the picture is in the header`);
  await sleep(600);
  const g = await me.evaluate((e) => ({ right: document.documentElement.clientWidth - e.getBoundingClientRect().right, img: e.querySelector("img")?.naturalWidth ?? 0 }));
  check(g.right < 40 && g.img > 0, `  at the far right (${Math.round(g.right)} px from the edge), with the photo from the library's server`);
  if (out) await p.screenshot({ path: path.join(out, `account-${width}.png`) });
  if (width < 500) {
    await me.click();
    const out1 = p.getByRole("button", { name: "Sign Out" }).first();
    check(await out1.waitFor({ timeout: 9000 }).then(() => true, () => false) && /#\/settings/.test(p.url()) && await p.getByRole("menu").count() === 0, "a press opens Settings, with no menu between");
    await sleep(900);
    const at = await out1.evaluate((e) => [Math.round(e.getBoundingClientRect().top), innerHeight, scrollY]);
    check(at[0] >= 0 && at[0] < at[1] - 40, `  at the sign-in row of that server (${at})`);
    await out1.click();
    check(await me.waitFor({ state: "detached", timeout: 9000 }).then(() => true, () => false), "Sign Out ends the sign-in at that server");
  }
}
check((await fetch(`${app.base}/users/someone-else/picture`, { headers: { referer: `${app.base}/` } })).status !== 200, "no other account's picture is passed on");
await browser.close();
finish(() => Promise.all([owner.stop(), app.stop()]));
