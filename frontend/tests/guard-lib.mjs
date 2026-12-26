// Shared helpers for the guards: the app on a free port with an empty library, small uploaded tracks, and a clean stop.
// Needs ffmpeg, a built UI and a Python with the backend's packages (AMETONE_PYTHON).
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "../..");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function loadPlaywright() {
  return import(process.env.PLAYWRIGHT ?? "/home/sakhund/Personal/Projects/Portfolio/node_modules/playwright/index.mjs");
}

/** A tiny pass/fail reporter: `check(cond, message)`, `finish()` prints the verdict and exits. */
export function reporter() {
  let failures = 0, total = 0;
  return {
    check(cond, msg) { total++; console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failures++; },
    finish(after) {
      console.log(failures ? `FAILED (${failures} of ${total})` : `ALL PASSED (${total})`);
      Promise.resolve(after?.()).finally(() => process.exit(failures ? 1 : 0));
    },
  };
}

const freePort = () => new Promise((res, rej) => {
  const s = net.createServer();
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => res(port)); });
  s.on("error", rej);
});

export function tone(file, seconds, freq = 440) {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `sine=frequency=${freq}:duration=${seconds}`, file]);
}

/** Start the backend on a free port with an empty library; resolves { base, dir, upload, api, stop }. */
export async function startBackend(label, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `ametone-guard-${label}-`));
  const lib = path.join(dir, "music"), cache = path.join(dir, "cache");
  fs.mkdirSync(lib);
  const port = await freePort();
  const env = { ...process.env, SAVE_DIRECTORY: lib, CACHE_DIRECTORY: cache, AMETONE_NO_DEFAULT_PLUGINS: "1", LIBRARY_WRITE_DELAY: "0", AMETONE_AUTH: "off" };
  delete env.REMOTE_URLS;
  delete env.AMETONE_PLUGINS; // no plugins from the shell
  Object.assign(env, extra); // undefined leaves one out
  const run = () => spawn(process.env.AMETONE_PYTHON || "python3",
    ["-m", "uvicorn", "ametone.app:app", "--app-dir", path.join(REPO, "backend"), "--host", "127.0.0.1", "--port", String(port), "--timeout-keep-alive", "60"],
    { env, stdio: ["ignore", fs.openSync(path.join(dir, "server.log"), "a"), fs.openSync(path.join(dir, "server.log"), "a")] });
  let child = run();
  const base = `http://127.0.0.1:${port}`;
  const ready = async () => {
    for (let i = 0; i < 120; i++) {
      try { if ((await fetch(`${base}/config`, { signal: AbortSignal.timeout(1000) })).ok) return true; } catch { /* not yet */ }
      await sleep(500);
    }
    return false;
  };
  if (!(await ready())) { child.kill(); throw new Error(`backend did not start (see ${dir}/server.log)`); }
  const api = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
    return r.json();
  };
  /** POST /library/upload: `audio` (+ optional `original`) files, `meta` fields (title, artist, ...), `cut` {start_time, end_time}. */
  const upload = async ({ id, title, artist = "Tester", audio, original, cut = {}, token }) => {
    const form = new FormData();
    form.set("meta", JSON.stringify({ video_id: id, filename_base: `${title} - ${artist}`, ...cut, effects: { ...cut }, meta: { title, artist } }));
    form.set("audio", new Blob([fs.readFileSync(audio)]), path.basename(audio));
    if (original) form.set("original", new Blob([fs.readFileSync(original)]), path.basename(original));
    const r = await fetch(`${base}/library/upload`, { method: "POST", body: form, headers: token ? { authorization: `Bearer ${token}` } : {} });
    if (!r.ok) throw new Error(`upload ${title}: ${r.status} ${await r.text()}`);
  };
  const items = async () => (await api("GET", "/library")).items;
  /** Stop the server and keep its folders; `back()` starts it again on the same port. */
  const down = async () => {
    if (child.exitCode !== null || child.signalCode) return;
    const old = child; // back() puts the next server in `child`
    const gone = new Promise((r) => { old.once("exit", r); setTimeout(() => old.kill("SIGKILL"), 8000).unref(); });
    old.kill("SIGTERM");
    await gone;
  };
  const back = async () => { child = run(); await ready(); };
  const stop = async () => {
    try { await fetch(`${base}/library/write-now`, { method: "POST" }); } catch {}
    await down();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  };
  return { base, dir, api, upload, items, stop, down, back };
}

/** A context that never shows the daily stories (they open full screen on the first visit of the day). */
export async function newContext(browser, opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => localStorage.setItem("ametone.stories.seen", new Date().toLocaleDateString("en-CA")));
  return ctx;
}

/** The environment for an Electron window in a desktop guard: only the virtual screen of `xvfb-run -a`, with its own runtime
 *  folder; it refuses the real display. */
export function desktopEnv(extra = {}) {
  const display = process.env.DISPLAY ?? "";
  if (!display || display === ":0" || display === ":1") {
    console.error(`DISPLAY is "${display}": run under xvfb-run -a, so no window opens on the real screen.`);
    process.exit(2);
  }
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), "ametone-guard-runtime-"));
  fs.chmodSync(runtime, 0o700);
  const env = { ...process.env, XDG_SESSION_TYPE: "x11", ELECTRON_OZONE_PLATFORM_HINT: "x11", XDG_RUNTIME_DIR: runtime, AMETONE_NO_DEFAULT_PLUGINS: "1", ...extra };
  for (const k of ["WAYLAND_DISPLAY", "WAYLAND_SOCKET", "SAVE_DIRECTORY", "REMOTE_URLS"]) delete env[k];
  return env;
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const listen = (srv) => new Promise((r) => srv.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${srv.address().port}`)));

/** Serve a built page (the client or app build) on its own address. */
export function serveDir(dir) {
  return listen(http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split("?")[0]), f = path.join(dir, p === "/" ? "index.html" : p);
    if (!fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
    fs.createReadStream(f).pipe(r);
  }));
}

/** A proxy before a server that can fail: `net.fault(url, method)` answers "cut", "silent", "late" (once, 2 s), a status, or nothing (it passes).
 *  `net.cut()` drops the open connections, `net.mute` lets nothing more through the open ones,
 *  `net.hold` keeps the playback events in `net.held` (functions that pass it on), as for a page that slept. */
export async function faultyProxy(base) {
  const to = new URL(base), net = { fault: () => 0, mute: false, hold: false, held: [] };
  const srv = http.createServer((q, r) => {
    const h = net.fault(new URL(q.url, "http://x"), q.method);
    if (h === "cut") return q.socket.destroy();
    if (h === "silent") return;
    if (h === "late") { net.fault = () => 0; return setTimeout(() => srv.emit("request", q, r), 2000); }
    if (h) return q.resume(), r.writeHead(h, { "access-control-allow-origin": "*", "content-type": "application/json" }).end('{"detail":"no"}');
    const up = http.request({ host: to.hostname, port: to.port, path: q.url, method: q.method, headers: { ...q.headers, host: to.host } }, (a) => {
      r.writeHead(a.statusCode, a.headers);
      a.on("data", (d) => net.hold && q.url.startsWith("/playback/events") ? net.held.push(() => r.write(d)) : net.mute || r.write(d) || (a.pause(), r.once("drain", () => a.resume())));
      a.on("end", () => net.mute || r.end());
    });
    up.on("error", () => r.destroy());
    r.on("close", () => up.destroy());
    q.pipe(up);
  });
  net.base = await listen(srv);
  net.cut = () => srv.closeAllConnections();
  return net;
}

/** Wait until `fn` is true, at most `ms`; answers whether it was. */
export async function until(fn, ms = 15000, every = 100) {
  for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await fn()) return true; await sleep(every); }
  return false;
}
