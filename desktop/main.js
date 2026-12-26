// Ametone desktop: starts the Python backend on a 127.0.0.1 port with a per-launch token, shows its UI, stops it at the
// end. Backend: the AMETONE_BACKEND launcher (port as $1), else `python3 -m uvicorn` in the repo.
const { app, BrowserWindow, dialog, ipcMain, net, session, shell } = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const netNode = require("node:net");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const tray = require("./tray");

const REPO = path.resolve(__dirname, "..");

/** AMETONE_<name> from the environment (a launcher such as the Nix wrapper sets them). */
function env(name) {
  return process.env[`AMETONE_${name}`] || "";
}
// -------------------------------------------------------------------------------------------------------------------
// The window/taskbar icon (the same file in the repo and in the Nix package: <app>/frontend/public).
const ICON = path.join(__dirname, "..", "frontend", "public", "icon-rounded-512.png"); // rounded tile: a desktop has no mask of its own
const TOKEN = crypto.randomBytes(24).toString("hex");
const COOKIE = "ametone_launch";
// A fixed data folder, which productName "Ametone" would otherwise move. Overlay scrollbars take no width, so the header
// and the player bar run the full window width.
app.commandLine.appendSwitch("enable-features", "OverlayScrollbar");
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", path.join(app.getPath("appData"), "ametone-desktop"));
const data = app.getPath("userData");
const prefsFile = path.join(data, "desktop.json");

let backend = null;
let port = 0;
let win = null;
let quitting = false;
let recovering = false; // a backend that went down is being brought back (DSK-07)
let restarting = false; // a deliberate restart is running: its stop is not a crash

// ---------------------------------------------------------------------------------------------- preferences

/** Desktop-only choices the backend cannot hold itself: the local music folder (null = no folder of its own) and
 *  the port of the last start (the page's own storage, offline tracks included, belongs to that address), and Keep
 *  Playing When Closed. */
function prefs() {
  try {
    const p = JSON.parse(fs.readFileSync(prefsFile, "utf8"));
    return {
      libraryDir: typeof p.libraryDir === "string" && p.libraryDir ? p.libraryDir : null,
      port: Number.isInteger(p.port) && p.port > 1024 && p.port < 65536 ? p.port : null,
      keepPlaying: p.keepPlaying === true,
    };
  } catch {
    return { libraryDir: null, port: null, keepPlaying: false };
  }
}

function savePrefs(p) {
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(prefsFile + ".tmp", JSON.stringify(p, null, 2));
  fs.renameSync(prefsFile + ".tmp", prefsFile);
}

// --------------------------------------------------------------------------------------------------- backend

function tryPort(want) {
  return new Promise((resolve, reject) => {
    const s = netNode.createServer();
    s.once("error", reject);
    s.listen(want, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

/** The same port as last time when it is free (stored tracks and settings in the page stay), else a new one. */
async function stablePort() {
  const saved = prefs().port;
  if (saved) {
    try {
      return await tryPort(saved);
    } catch {
      /* taken: pick another and remember it */
    }
  }
  const p = await tryPort(0);
  savePrefs({ ...prefs(), port: p });
  return p;
}

function get(pathname, timeout = 1000) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: pathname, timeout, headers: { Cookie: `${COOKIE}=${TOKEN}` } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", () => resolve(0));
    req.on("timeout", () => { req.destroy(); resolve(0); });
  });
}

function post(pathname) {
  const req = http.request({ host: "127.0.0.1", port, path: pathname, method: "POST", headers: { Cookie: `${COOKIE}=${TOKEN}` } });
  req.on("error", () => {});
  req.end();
}

// An audio file the app was started with, or a second start handed over (DSK-24): the page plays it once it asks.
const AUDIO = /\.(mp3|flac|wav|m4a|aac|ogg|oga|opus|aiff?|alac|wma|mp4)$/i;
let opened = null; // { path, waiting }
function audioIn(argv, cwd) {
  for (const a of argv.slice(1)) {
    if (a.startsWith("-") || !AUDIO.test(a)) continue;
    try {
      const file = a.startsWith("file:") ? fileURLToPath(a) : path.resolve(cwd, a);
      if (fs.statSync(file).isFile()) return file;
    } catch { /* not a file here */ }
  }
  return null;
}
function openAudio(file) {
  if (!file) return;
  opened = { path: file, waiting: true };
  if (win) win.webContents.send("file:opened");
}

/** The backend's JSON answer to a POST; {} when there is none. */
function ask(pathname, body) {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port, path: pathname, method: "POST", timeout: 10000, headers: { Cookie: `${COOKIE}=${TOKEN}`, "content-type": "application/json" } }, (res) => {
      let text = "";
      res.setEncoding("utf8").on("data", (c) => { text += c; }).on("end", () => { try { resolve(res.statusCode === 200 ? JSON.parse(text) : {}); } catch { resolve({}); } });
    });
    req.on("error", () => resolve({}));
    req.on("timeout", () => { req.destroy(); resolve({}); });
    req.end(JSON.stringify(body));
  });
}

// Logs must not pile up: a file at AMETONE_LOG_MAX_MB (10) or more moves to.1,.1 to.2...,
// keeping AMETONE_LOG_KEEP (3) old ones.
const LOG_MAX = Math.max(0.001, Number(process.env.AMETONE_LOG_MAX_MB) || 10) * 1024 * 1024;
const LOG_KEEP = Number.isFinite(Number(process.env.AMETONE_LOG_KEEP)) && process.env.AMETONE_LOG_KEEP !== undefined && process.env.AMETONE_LOG_KEEP !== "" ? Math.max(0, Math.floor(Number(process.env.AMETONE_LOG_KEEP))) : 3;
function rotateLog(file) {
  try {
    if (fs.statSync(file).size < LOG_MAX) return;
    if (LOG_KEEP < 1) { fs.rmSync(file, { force: true }); return; }
    fs.rmSync(`${file}.${LOG_KEEP}`, { force: true });
    for (let i = LOG_KEEP - 1; i >= 1; i--) {
      if (fs.existsSync(`${file}.${i}`)) fs.renameSync(`${file}.${i}`, `${file}.${i + 1}`);
    }
    fs.renameSync(file, `${file}.1`);
  } catch { /* no file yet, or busy: ignore */ }
}

/** The backend is there: also while it waits for a music folder whose drive is not connected (504, LIB-63): the window
 *  says so and lets another folder be chosen. */
const answers = (status) => status === 200 || status === 504;

async function startBackend() {
  port = await stablePort();
  const cache = path.join(data, "cache");
  fs.mkdirSync(cache, { recursive: true });
  const { libraryDir } = prefs();
  const childEnv = {
    ...process.env,
    CACHE_DIRECTORY: cache,
    AMETONE_LAUNCH_TOKEN: TOKEN,
    // The backend keeps backend.log itself (rotating); this side keeps only what it prints before logging starts.
    AMETONE_LOG_FILE: path.join(data, "backend.log"),
  };
  delete childEnv.SAVE_DIRECTORY;
  if (libraryDir) childEnv.SAVE_DIRECTORY = libraryDir;
  const cmd = env("BACKEND")
    ? [env("BACKEND"), [String(port)], {}]
    : [env("PYTHON") || "python3", ["-m", "uvicorn", "ametone.app:app", "--app-dir", "backend", "--host", "127.0.0.1", "--port", String(port), "--timeout-graceful-shutdown", "2", "--timeout-keep-alive", "60", "--no-server-header"], { cwd: REPO }];
  rotateLog(path.join(data, "backend.log"));
  rotateLog(path.join(data, "backend-start.log"));
  // backend-start.log holds the start only: the output until the
  // server answers. After that the last output is kept in memory and written only if the server stops by itself.
  const log = fs.createWriteStream(path.join(data, "backend-start.log"), { flags: "a" });
  log.on("error", () => {});
  let started = false;
  const tail = [];
  const take = (chunk) => {
    if (!started) log.write(chunk);
    else if (tail.push(chunk) > 200) tail.shift();
  };
  const child = spawn(cmd[0], cmd[1], { ...cmd[2], env: childEnv, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", take);
  child.stderr.on("data", take);
  backend = child;
  child.on("error", () => {});
  child.on("exit", (code, signal) => {
    const unexpected = !quitting && !child.stopping;
    if (started && unexpected && tail.length) log.write(`--- the last output before it stopped (${signal ? `signal ${signal}` : `exit code ${code}`}) ---\n${Buffer.concat(tail).toString()}`);
    log.end();
    if (backend === child) backend = null;
    if (unexpected && win) void recover(`The Ametone backend stopped (exit code ${code}).`);
  });
  for (let i = 0; i < 120; i++) {
    if (answers(await get("/config"))) {
      started = true;
      log.write(`--- answering on port ${port}; later output is in backend.log ---\n`);
      return;
    }
    if (!backend) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The backend did not start. See ${path.join(data, "backend-start.log")} and ${path.join(data, "backend.log")}.`);
}

/** The window found its backend down (DSK-07): start it again, wait up to 30 s for /config, then reload. If that fails,
 *  an error box, and the app quits. */
async function recover(reason) {
  if (recovering || restarting || quitting || !win) return;
  recovering = true;
  try {
    let ok = true;
    if (!backend) ok = await startBackend().then(() => true, () => false);
    for (let i = 0; ok && i < 30; i++) {
      if (answers(await get("/config"))) {
        if (!win || win.isDestroyed()) return;
        await session.defaultSession.cookies.set({ url: `http://127.0.0.1:${port}/`, name: COOKIE, value: TOKEN, httpOnly: true, sameSite: "strict" });
        await win.loadURL(`http://127.0.0.1:${port}/?started=${Date.now()}`);
        return;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    dialog.showErrorBox("Ametone", `${reason} See ${path.join(data, "backend.log")} and ${path.join(data, "backend-start.log")}.`);
    app.quit();
  } finally {
    recovering = false;
  }
}

function stopBackend() {
  return new Promise((resolve) => {
    if (!backend) return resolve();
    const b = backend;
    b.stopping = true; // a deliberate stop (quit or restart), not a crash
    const kill = setTimeout(() => b.kill("SIGKILL"), 5000);
    b.once("exit", () => { clearTimeout(kill); resolve(); });
    b.kill("SIGTERM");
  });
}

// ---------------------------------------------------------------------------------------------------- window

async function openWindow() {
  const url = `http://127.0.0.1:${port}/`;
  await session.defaultSession.cookies.set({ url, name: COOKIE, value: TOKEN, httpOnly: true, sameSite: "strict" });
  // A service worker left from the last start can hold the first load without an answer. The page registers it again;
  // stored files are not touched.
  await session.defaultSession.clearStorageData({ storages: ["serviceworkers"] }).catch(() => {});
  // The page asks for nothing beyond copying text and full screen: every other permission (camera, microphone,
  // location, notifications, ...) is refused, asked or checked.
  const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 360, minHeight: 400, backgroundColor: "#111318", title: "Ametone", show: false,
    icon: fs.existsSync(ICON) ? ICON : undefined,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, additionalArguments: process.argv.includes("--performance") ? ["--ametone-performance"] : [] },
  });
  win.setMenuBarVisibility(false);
  win.once("ready-to-show", () => win.show());
  // Links to other sites open in the system browser; the window only ever shows the local backend.
  win.webContents.setWindowOpenHandler(({ url: u, frameName }) => { if (tray.isMini(u, frameName)) return tray.MINI_WINDOW; if (/^https?:/.test(u)) shell.openExternal(u); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, u) => { if (!u.startsWith(url)) { e.preventDefault(); if (/^https?:/.test(u)) shell.openExternal(u); } });
  // The page has unsaved changes and the window is closing or reloading: ask here, since Electron shows no question of its
  // own. Not when the app itself restarts or stops its backend.
  win.webContents.on("will-prevent-unload", (e) => {
    if (!(quitting || restarting || recovering)) tray.showWindow();
    const leave = quitting || restarting || recovering || dialog.showMessageBoxSync(win, {
      type: "question", buttons: ["Leave", "Stay"], defaultId: 1, cancelId: 1, title: "Ametone",
      message: "Leave without saving?", detail: "The track open in the editor has changes that are not saved.",
    }) === 0;
    if (leave) e.preventDefault(); // lets the page go
  });
  tray.watch(win);
  win.on("closed", () => { win = null; });
  // A page that cannot reach its backend (connection refused and the like; -3 is a navigation that was replaced).
  win.webContents.on("did-fail-load", (_e, code, _desc, failed, isMainFrame) => {
    if (isMainFrame && code !== -3 && failed.startsWith("http://127.0.0.1:")) void recover("The window could not reach the Ametone backend.");
  });
  watchRenderer(win);
  await win.loadURL(url);
}

// Page errors and crashes go to renderer.log beside backend.log. A page
// whose process died is reloaded rather than left blank.
function watchRenderer(w) {
  const file = path.join(data, "renderer.log");
  rotateLog(file);
  let writes = 0;
  const note = (line) => {
    if (++writes % 50 === 0) rotateLog(file);
    try { fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`); } catch { /* disk full: ignore */ }
  };
  w.webContents.on("console-message", (e, level, message, line, source) => {
    // Electron 35+ passes one event object; older versions pass the fields as arguments (level 3 = error).
    const lvl = e && e.level !== undefined ? e.level : level;
    if (lvl !== "error" && lvl !== 3) return;
    const msg = e && e.message !== undefined ? e.message : message;
    const where = e && e.sourceId !== undefined ? `${e.sourceId}:${e.lineNumber}` : `${source}:${line}`;
    note(`console error: ${msg} (${where})`);
  });
  w.webContents.on("render-process-gone", (_e, details) => {
    note(`page process gone: ${details.reason} (exit ${details.exitCode})`);
    if (details.reason !== "clean-exit" && !w.isDestroyed()) w.webContents.reload();
  });
  w.webContents.on("unresponsive", () => note("page unresponsive"));
}

async function restart(view = "settings") {
  const old = win;
  restarting = true;
  try {
    await stopBackend();
    await startBackend();
  } finally {
    restarting = false;
  }
  if (old) {
    await session.defaultSession.cookies.set({ url: `http://127.0.0.1:${port}/`, name: COOKIE, value: TOKEN, httpOnly: true, sameSite: "strict" });
    // A fresh address: loading the same one (same port, only the #hash) would be a jump inside the page, not a
    // reload, and the page would keep the state of the library mode it just left (endless loading).
    await old.loadURL(`http://127.0.0.1:${port}/?started=${Date.now()}#/${view}`);
  }
}

// ------------------------------------------------------------------------------------------------------- IPC

// Only the app's own page may call these, not another site or a guest page: the frame's address is checked on every call.
const fromApp = (e) => {
  const u = e.senderFrame?.url || "";
  return u.startsWith(`http://127.0.0.1:${port}/`) && !new URL(u).pathname.startsWith("/share/");
};
const handle = (name, fn) => ipcMain.handle(name, (e, ...args) => {
  if (!fromApp(e)) throw new Error("Not allowed from this page.");
  return fn(e, ...args);
});

handle("library:get", () => prefs());
// The page draws its logo in the chosen Colour and sends it here for the window and taskbar (null: the file's own).
handle("window:icon", (_e, dataUrl) => {
  if (!win) return;
  const { nativeImage } = require("electron");
  const img = typeof dataUrl === "string" && dataUrl.startsWith("data:image/png") ? nativeImage.createFromDataURL(dataUrl) : null;
  if (img && !img.isEmpty()) win.setIcon(img);
  else if (fs.existsSync(ICON)) win.setIcon(ICON);
  tray.setImage(img && !img.isEmpty() ? img : nativeImage.createFromPath(ICON));
});
handle("library:choose", async () => {
  const r = await dialog.showOpenDialog(win, { title: "Music folder", properties: ["openDirectory", "createDirectory"] });
  return r.canceled ? null : r.filePaths[0];
});
/** null = use an Ametone server (remote mode, configured on the Settings page); a path = own this folder. */
handle("library:set", async (_e, dir, view) => {
  if (dir !== null && (typeof dir !== "string" || !path.isAbsolute(dir))) throw new Error("Choose a folder");
  savePrefs({ ...prefs(), libraryDir: dir });
  await restart(view === "library" ? "library" : "settings");
  return prefs();
});

handle("file:waiting", () => !!opened?.waiting);
// Only the file the system handed over: the page names no path.
handle("file:read", async () => {
  if (!opened) return null;
  const file = opened.path;
  opened.waiting = false;
  const details = await ask("/opened-file", { path: file });
  return { path: file, name: path.basename(file), details, bytes: details.track_id ? null : await fs.promises.readFile(file) };
});

// Delete After Import: originals of files whose copies are now in the library. A file inside the
// library folder is never deleted (it may be the copy itself); only absolute paths to files.
handle("files:delete", async (_e, paths) => {
  const lib = prefs().libraryDir;
  const libReal = lib ? await fs.promises.realpath(lib).catch(() => path.resolve(lib)) : null;
  // Inside the library (links followed): never deleted here. "..foo" is a name inside it, not a step out.
  const inside = (real) => {
    if (!libReal) return false;
    const rel = path.relative(libReal, real);
    return rel === "" || (!path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep));
  };
  let deleted = 0;
  for (const p of Array.isArray(paths) ? paths : []) {
    if (typeof p !== "string" || !path.isAbsolute(p)) continue;
    try {
      const real = await fs.promises.realpath(p);
      if (inside(real) || inside(path.resolve(p))) continue;
      if ((await fs.promises.lstat(p)).isFile()) { await fs.promises.unlink(p); deleted++; }
    } catch { /* gone already, or not ours to delete */ }
  }
  return { deleted };
});

// A network change re-probes the library server's addresses at once (home first).
let online = null;
setInterval(() => {
  const now = net.isOnline();
  if (online !== null && now !== online && backend) post("/remote/probe");
  online = now;
}, 3000);

// ---------------------------------------------------------------------------------------------------- start

// A closing copy holds the one-copy lock while its backend stops (up to 5 s) and leaves a note with the time. A new copy
// that finds a fresh note waits for the lock instead of quitting.
const CLOSING = path.join(data, "closing");
const closingCopy = () => {
  try {
    return Date.now() - Number(fs.readFileSync(CLOSING, "utf8")) < 15000;
  } catch {
    return false;
  }
};
/** What a second start tells the running copy. */
const START = { file: audioIn(process.argv, process.cwd()) };
async function lockAfterClosing() {
  for (const end = Date.now() + 15000; Date.now() < end; ) {
    await new Promise((r) => setTimeout(r, 300));
    if (app.requestSingleInstanceLock(START)) return true;
  }
  return false;
}

function run() {
  fs.rmSync(CLOSING, { force: true });
  openAudio(START.file);
  app.on("second-instance", (_e, _argv, _cwd, handed) => {
    tray.showWindow();
    openAudio(handed?.file);
  });
  app.whenReady().then(async () => {
    try {
      await startBackend();
      tray.setup({ window: () => win, on: () => prefs().keepPlaying, save: (v) => savePrefs({ ...prefs(), keepPlaying: v }), icon: ICON, handle });
      await openWindow();
    } catch (e) {
      dialog.showErrorBox("Ametone", String(e.message || e));
      app.quit();
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (e) => {
    if (quitting || !backend) return;
    e.preventDefault();
    quitting = app.ametoneQuitting = true;
    try {
      fs.writeFileSync(CLOSING, String(Date.now()));
    } catch {
      /* no note: a copy opened in the next seconds quits */
    }
    stopBackend().then(() => app.quit());
  });
}

if (app.requestSingleInstanceLock(START)) run();
else if (closingCopy()) void lockAfterClosing().then((ok) => (ok ? run() : app.quit()));
else app.quit();
