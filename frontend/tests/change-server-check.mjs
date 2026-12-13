// Guard for PHN-33: Change Server in the Android app's page. The same server at another address keeps everything on the
// device; another server says first what goes (with its size, and what could not be sent), and then the copies, the
// choices of what to keep and the old server's remembered lists are gone while its waiting changes stay for it.
// Starts its own backends on throwaway libraries (ffmpeg) and stops them again.
// Usage: VITE_APP=1 npx vite build --outDir <dir> --emptyOutDir; node frontend/tests/change-server-check.mjs <dir>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadPlaywright, reporter, sleep, startBackend, tone } from "./guard-lib.mjs";

const dir = process.argv[2];
if (!dir || !fs.existsSync(path.join(dir, "index.html"))) { console.error("usage: node change-server-check.mjs <app build>"); process.exit(2); }
const { chromium } = await loadPlaywright();
const { check, finish } = reporter();
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const site = http.createServer((q, r) => {
  const p = q.url.split("?")[0], f = path.join(dir, p === "/" ? "index.html" : decodeURIComponent(p));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => site.listen(0, "127.0.0.1", r));
const SITE = `http://127.0.0.1:${site.address().port}`;

/** A second address of a server, which can be switched off. */
async function way(be) {
  const s = { up: true };
  const port = new URL(be.base).port;
  const srv = http.createServer((q, r) => {
    if (!s.up) return q.socket.destroy();
    const up = http.request({ host: "127.0.0.1", port, path: q.url, method: q.method, headers: { ...q.headers, host: `127.0.0.1:${port}` } }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
    up.on("error", () => r.destroy());
    q.pipe(up);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  s.base = `http://127.0.0.1:${srv.address().port}`;
  s.close = () => { srv.closeAllConnections(); srv.close(); };
  return s;
}
const until = async (fn, ms = 20000) => { for (let t = 0; t < ms; t += 250) { if (await fn()) return true; await sleep(250); } return false; };
const kept = (p) => p.evaluate(async () => {
  const names = [];
  try { for await (const n of (await (await navigator.storage.getDirectory()).getDirectoryHandle("tracks")).keys()) names.push(n); } catch { /* none */ }
  return { files: names.filter((n) => n.endsWith(".ok")).length, choices: JSON.parse(localStorage.getItem("ametone.offline.v1") || "{}").kept?.length ?? 0 };
});
const away = (p) => p.evaluate(() => new Promise((ok) => {
  const r = indexedDB.open("ametone-away", 1);
  r.onsuccess = () => {
    const t = r.result.transaction(["snap", "queue"]), k = t.objectStore("snap").getAllKeys(), q = t.objectStore("queue").getAll();
    t.oncomplete = () => { r.result.close(); ok({ lists: k.result.map(String), queue: q.result }); };
  };
}));
const link = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("ametone.server") || "{}"));

const one = await startBackend("cs-one", { AMETONE_AUTH: "", AMETONE_SETUP_CODE: "TEST2345" });
const two = await startBackend("cs-two");
const net = await way(one);
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  const admin = await one.api("POST", "/auth/setup", { name: "alex", password: "alex-pass-1", app: true, code: "TEST-2345" });
  const song = path.join(one.dir, "t.mp3");
  tone(song, 20);
  await one.upload({ id: "onesong", title: "On Server One", audio: song, token: admin.token });
  await two.upload({ id: "twosong", title: "On Server Two", audio: song });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(([b, t, k]) => {
    localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA"));
    localStorage.setItem("ametone.shared", "off");
    if (localStorage.getItem("ametone.server")) return;
    localStorage.setItem("ametone.server", JSON.stringify({ base: b, token: t, mediaKey: k, addresses: [b] }));
    localStorage.setItem("ametone.offline.v1", JSON.stringify({ downloadOn: "any", kept: [{ kind: "favorites", key: "", name: "Favorites" }] }));
  }, [one.base, admin.token, admin.media_key]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  await p.goto(`${SITE}/#/library`);
  await p.getByText("On Server One", { exact: true }).first().waitFor();
  const heart = () => p.getByRole("button", { name: /^(Unf|F)avorite On Server One/ }).first().click();
  await heart();
  check(await until(async () => (await kept(p)).files === 1), "a track of server one is kept on the device");
  check(await until(async () => !!(await link(p)).serverId), "the device knows the server's id");

  const address = () => p.getByRole("textbox", { name: "Server Address" });
  const change = async (to) => {
    await p.evaluate(() => { location.hash = "#/settings"; });
    await p.getByRole("button", { name: "Change Server" }).click();
    await address().fill(to);
    await p.getByRole("button", { name: "Connect", exact: true }).click();
  };

  // The same server at another address: the sign-in there is this one, nothing is asked and nothing goes.
  await change(net.base);
  check(await until(async () => (await link(p)).base === net.base || (await link(p)).addresses?.length === 2), "the same server at another address: the address joins its list");
  await p.getByText("On Server One", { exact: true }).first().waitFor();
  const same = await link(p);
  check(same.addresses.length === 2 && same.addresses[0] === one.base && same.token === admin.token, "its first address and the sign-in stay");
  await sleep(4000);
  const after = await kept(p);
  check(after.files === 1 && after.choices === 1, "copies and choices stay");

  // Another server, with the old one away: only its second address is in the list, and that stops answering.
  await p.evaluate((b) => { const l = JSON.parse(localStorage.getItem("ametone.server")); localStorage.setItem("ametone.server", JSON.stringify({ ...l, base: b, addresses: [b] })); }, net.base);
  await p.reload();
  await p.getByText("On Server One", { exact: true }).first().waitFor();
  await sleep(1500);
  net.up = false;
  await heart();
  check(await until(async () => (await away(p)).queue.length === 1), "a change waits for server one");
  await change(two.base);
  const dialog = p.getByRole("alertdialog").or(p.getByRole("dialog"));
  await dialog.getByText("Change server?").waitFor();
  const said = (await dialog.first().innerText()).replace(/\s+/g, " ");
  check(/Offline copies from 127\.0\.0\.1:\d+ are removed from this phone \(\d+ MB\)\./.test(said), `it says what goes: ${said}`);
  check(/1 change could not be sent/.test(said), "and what could not be sent");
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await sleep(500);
  check((await link(p)).base === net.base && (await kept(p)).files === 1, "Cancel: still on server one, with its copies");
  await p.getByRole("button", { name: "Connect", exact: true }).click();
  await dialog.getByRole("button", { name: "Change Server" }).click();
  await p.getByText("On Server Two", { exact: true }).first().waitFor();
  const gone = await kept(p), left = await away(p);
  check(gone.files === 0 && gone.choices === 0, "the copies and the choices of what to keep are gone");
  check(!left.lists.some((k) => k.startsWith(net.base)), "the remembered lists of server one are gone");
  check(left.queue.length === 1, "the change still waits for server one");
  await sleep(3000);
  check((await two.items()).every((t) => !t.favorite) && (await away(p)).queue.length === 1, "and does not go to server two");

  // Back to server one: what waited goes there. Nothing of server two is on the device, so nothing is asked.
  net.up = true;
  await change(net.base);
  await p.getByLabel("Username").fill("alex");
  await p.getByLabel("Password").last().fill("alex-pass-1");
  await p.getByRole("button", { name: "Connect", exact: true }).click();
  await p.getByText("On Server One", { exact: true }).first().waitFor();
  check(await until(async () => (await away(p)).queue.length === 0), "back on server one the waiting change is sent");
  const now = await (await fetch(`${one.base}/library`, { headers: { authorization: `Bearer ${(await link(p)).token}` } })).json(); // a new sign-in on a device ends its old one
  check(now.items[0].favorite === false || now.items[0].favorite === 0, "and the server has it");
} finally {
  await browser.close();
  net.close();
  site.close();
  await one.stop();
  await two.stop();
}
finish();
