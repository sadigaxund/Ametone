// Guard for DSK-20 to DSK-22 in the desktop app: the first start's dialog, each step and the reasons it does not work,
// nothing kept before it worked, the Library at the end, Add Server, Sign In Again, and from a folder to a server.
// Needs Electron in desktop/node_modules (or ELECTRON=<binary>), ffmpeg, a built UI, a display.
// Usage: xvfb-run -a node frontend/tests/desktop-connect-check.mjs [folder for screenshots]
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, REPO, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const shots = process.argv[2];
const { _electron } = await loadPlaywright();
const { check, finish } = reporter();
const DESK = path.join(REPO, "desktop");
const ELECTRON = process.env.ELECTRON ?? path.join(DESK, "node_modules/electron/dist/electron");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-connect-"));
const data = path.join(dir, "data"), lib = path.join(dir, "music");
fs.mkdirSync(data); fs.mkdirSync(lib);
const env = { ...process.env, ELECTRON_OZONE_PLATFORM_HINT: "x11", AMETONE_NO_DEFAULT_PLUGINS: "1" };
for (const k of ["WAYLAND_DISPLAY", "SAVE_DIRECTORY", "REMOTE_URLS"]) delete env[k];

const server = await startBackend("connect", { AMETONE_AUTH: "", AMETONE_SETUP_CODE: "TEST2345" });
const other = await startBackend("connect2");
const loginPage = http.createServer((q, r) => { r.writeHead(302, { location: "https://login.example.com/" }); r.end(); }).listen(0, "127.0.0.1");
await new Promise((r) => loginPage.once("listening", r));
let app, page;
const stop = async () => {
  await app?.close().catch(() => {});
  loginPage.close();
  await server.stop();
  await other.stop();
  fs.rmSync(dir, { recursive: true, force: true });
};
process.on("uncaughtException", (e) => { console.error(String(e).slice(0, 1500)); for (const f of ["backend-start.log", "backend.log", "renderer.log"]) try { console.error(f, fs.readFileSync(path.join(data, f), "utf8").slice(-1500)); } catch {} void stop().then(() => process.exit(1)); });
const post = (url, body, token) => fetch(server.base + url, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }).then((r) => r.json());
await post("/auth/setup", { name: "alex", password: "password-alex", code: "TEST-2345" });
const token = (await post("/auth/login", { name: "alex", password: "password-alex", app: true })).token;
const mp3 = path.join(dir, "a.mp3");
tone(mp3, 3);
await server.upload({ id: "t1", title: "Neon Rain", audio: mp3, token });

async function open() {
  app = await _electron.launch({ executablePath: ELECTRON, args: [DESK, `--user-data-dir=${data}`, "--mute-audio"], env });
  page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  await page.waitForLoadState("domcontentloaded");
  await page.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
}
const dialog = () => page.getByRole("dialog");
const button = (name) => dialog().getByRole("button", { name, exact: true });
const alert = async () => (await dialog().getByRole("alert").textContent()).trim();
const shot = (n) => shots && dialog().screenshot({ path: path.join(shots, `connect-${n}.png`) }).catch(() => {});
const mode = () => page.evaluate(async () => (await (await fetch("/config")).json()).library.mode);

await open();
await dialog().getByText("Where Is Your Music?").waitFor();
await shot("1-where");
await dialog().getByText("Ametone Server").click();
const address = () => dialog().getByRole("textbox", { name: "Server Address" });
const tryAddress = async (a) => { await address().fill(a); await button("Connect").click(); await button("Connect").waitFor(); await dialog().getByRole("alert").waitFor(); return alert(); };
check((await tryAddress("127.0.0.1:9")) === "No server answers at this address. Check the address, and that the server is running.", "nothing answers: says so and keeps what was typed");
check((await address().inputValue()) === "127.0.0.1:9", "the address stays");
await shot("2-none");
check((await tryAddress(`127.0.0.1:${loginPage.address().port}`)).startsWith("A login page stands in front"), "a login page in front");
check(await dialog().getByRole("button", { name: "Cloudflare Access", exact: true }).isVisible(), "Extra Headers open by themselves");
await shot("3-login");
await button("Back").click();
await dialog().getByText("This Computer").waitFor();
check(true, "Back goes one step back");
await dialog().getByText("Ametone Server").click();
await address().fill(server.base);
await page.keyboard.press("Enter");
await dialog().getByRole("textbox", { name: "Username" }).waitFor();
check(true, "Enter goes on, and the server with accounts asks for a sign-in");
check((await mode()) === "none", "nothing is kept yet");
await dialog().getByRole("textbox", { name: "Username" }).fill("alex");
await dialog().getByLabel("Password").last().fill("wrong-word");
await button("Sign In").click();
await dialog().getByRole("alert").waitFor();
check((await alert()) === "Wrong username or password.", "a wrong password");
await shot("4-wrong");
await page.keyboard.press("Escape");
await dialog().waitFor({ state: "detached" });
check((await mode()) === "none", "Esc closes it and leaves everything as it was");

// The banner on Import opens it at the address. A code this time.
await page.getByRole("button", { name: "Ametone Server" }).click();
await address().fill(server.base);
await button("Connect").click();
await dialog().getByText("Use a Code").click();
const { code } = await post("/auth/pair", {}, token);
await dialog().getByRole("textbox", { name: "Code" }).fill(code);
await shot("5-code");
await button("Sign In").click();
await page.getByText("Neon Rain").first().waitFor();
check(new URL(page.url()).hash.startsWith("#/library") && (await dialog().count()) === 0, "connected with a code: the Library opens, without a restart");

// Settings: another address. A different server is not taken, another address of the same one is.
await page.evaluate(() => { location.hash = "#/settings"; });
const add = async (a) => {
  await page.getByRole("button", { name: "Add Server" }).click();
  await page.getByPlaceholder("e.g. music.example.com").fill(a);
  await page.getByRole("button", { name: "Save & Test" }).click();
};
await add(other.base);
await page.getByText("This is a different server. Add only other addresses of the server you use.").waitFor();
const list = () => page.evaluate(async () => (await (await fetch("/remote/servers")).json()).servers.map((s) => s.url));
check((await list()).length === 1, "a different server is not added");
await page.getByRole("button", { name: "Cancel" }).click();
await add(server.base.replace("127.0.0.1", "localhost"));
await page.getByText(/Answered in/).waitFor();
await sleep(1500);
check((await list()).length === 2, "another address of the same server is");

// The server signs this computer out: it asks by itself, with the name filled in.
await fetch(server.base + "/auth/password", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ current: "password-alex", new: "password-alex2" }) });
await page.evaluate(() => { location.hash = "#/library"; });
await page.evaluate(() => { void fetch("/library").then(() => window.dispatchEvent(new Event("ametone:signed-out"))); });
await dialog().getByText("Sign In Again").waitFor();
check((await dialog().getByRole("textbox", { name: "Username" }).inputValue()) === "alex", "signed out there: Sign In Again opens, with the name");
await shot("6-again");
await dialog().getByLabel("Password").last().fill("password-alex2");
await button("Sign In").click();
await dialog().waitFor({ state: "detached" });
check((await page.evaluate(async () => (await (await fetch("/config")).json()).owner_auth.user?.name)) === "alex", "and signs in again");

// The last address removed: everything that needs a library goes, without a reload.
await page.evaluate(() => { location.hash = "#/settings"; });
for (let left = 2; left; left--) {
  await page.locator("button:has-text('http://')").first().click();
  await page.getByRole("button", { name: "Remove this server" }).click();
  await sleep(2500);
}
await page.getByRole("button", { name: "Connect to Server" }).waitFor();
check((await page.getByRole("navigation").first().getByText("Library", { exact: true }).count()) === 0, "all removed: Connect to Server again, and no Library tab");
if (shots) await page.screenshot({ path: path.join(shots, "connect-7-settings.png") });
const proc = app.process();
const gone = new Promise((r) => (proc.exitCode !== null ? r() : proc.once("exit", r)));
await app.close();
await Promise.race([gone, sleep(15000)]); // its server stops first
check(proc.exitCode !== null || proc.signalCode !== null, "the app ends");
await sleep(500);

// From a folder on this computer: the folder stays until the server worked.
fs.writeFileSync(path.join(data, "desktop.json"), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(data, "desktop.json"), "utf8")), libraryDir: lib }));
await open();
await page.evaluate(() => { localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")); location.hash = "#/settings"; });
await page.getByText("Ametone Server", { exact: true }).first().click();
const signIn = async () => {
  await address().fill(server.base);
  await button("Connect").click();
  await dialog().getByRole("textbox", { name: "Username" }).fill("alex");
  await dialog().getByLabel("Password").last().fill("password-alex2");
  await button("Sign In").click();
  await dialog().getByText("Switch to Your Server?").waitFor();
};
await signIn();
await shot("8-switch");
await button("Cancel").click();
await sleep(1000);
check((await mode()) === "local" && (await list()).length === 0, "cancelled: the folder stays and the server is forgotten");
await page.getByText("Ametone Server", { exact: true }).first().click();
await signIn();
await button("Switch").click();
await page.getByText("Neon Rain").first().waitFor({ timeout: 40000 });
check(new URL(page.url()).hash.startsWith("#/library") && fs.existsSync(lib), "switched: the app restarts in the server's Library, the folder is untouched");

// Someone who only listens there: no Import here either (ROL-07).
const t2 = (await post("/auth/login", { name: "alex", password: "password-alex2", app: true })).token;
await post("/auth/users", { name: "lisa", password: "password-lisa", role: "listener" }, t2);
await page.evaluate(async () => {
  await fetch("/remote/signout", { method: "POST" });
  await fetch("/remote/signin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "lisa", password: "password-lisa" }) });
  location.reload();
});
await sleep(1500);
await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Library" }).waitFor();
check((await page.getByRole("link", { name: "Import" }).count()) === 0 && (await page.getByText("Trash", { exact: true }).count()) === 0, "a listener there has no Import and no Trash here");
await page.evaluate(() => { location.hash = "#/settings"; });
await page.getByText("Servers", { exact: true }).waitFor();
check((await page.locator("#settings-plugins").count()) === 1, "this computer's own plugins and the server list stay");
finish(stop);
