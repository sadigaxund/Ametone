// Ametone desktop: a window around the Ametone backend (docs/desktop-and-storage.md, step 3).
// All logic stays in the Python backend. This file starts it on a remembered 127.0.0.1 port with a per-launch token,
// waits for it, shows its UI, and stops it when the window closes.
//
// Backend command, in order: AMETONE_BACKEND (or the old YOUTIFY_BACKEND; a launcher script, e.g. the Nix wrapper; gets the port as $1),
// else `python3 -m uvicorn ametone.app:app --app-dir backend` in the repo (development).
const { app, BrowserWindow, dialog, ipcMain, net, session, shell } = require("electron");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const netNode = require("node:net");
const path = require("node:path");

const REPO = path.resolve(__dirname, "..");

// ---- One-time move from the Youtify names (3.4.0); delete together with backend/ametone/legacy.py, once the user says ----
/** AMETONE_<name>, else the old YOUTIFY_<name> (a launcher set up before the rename keeps working). */
function envOld(name) {
  return process.env[`AMETONE_${name}`] || process.env[`YOUTIFY_${name}`] || "";
}

/**
 * The data folder (settings, this window's offline copies, logs, the music-folder choice) moves from youtify-desktop to
 * ametone-desktop by one rename, never a copy; the old name stays as a link so an older app still finds it. Anything
 * unexpected (no permission, both holding files) moves nothing and keeps using the folder that has the data.
 */
function moveDataFolder(appData) {
  const old = path.join(appData, "youtify-desktop");
  const next = path.join(appData, "ametone-desktop");
  try {
    if (fs.lstatSync(old).isSymbolicLink()) return next; // moved before
  } catch {
    return next; // nothing old
  }
  if (fs.existsSync(next)) {
    if (fs.readdirSync(next).length) return next; // both exist: the new one wins, the old is left as it is
    try { fs.rmdirSync(next); } catch { return old; }
  }
  try {
    fs.renameSync(old, next);
  } catch {
    return old;
  }
  try { fs.symlinkSync("ametone-desktop", old); } catch { /* no link: an older app would start fresh, nothing lost */ }
  return next;
}
// -------------------------------------------------------------------------------------------------------------------
// The window/taskbar icon (the same file in the repo and in the Nix package: <app>/frontend/public).
const ICON = path.join(__dirname, "..", "frontend", "public", "icon-rounded-512.png"); // rounded tile: a desktop has no mask of its own
const TOKEN = crypto.randomBytes(24).toString("hex");
const COOKIE = "ametone_launch";
// Fixed data folder (~/.config/ametone-desktop): productName "Ametone" (window class, icon) would otherwise move it.
// Overlay scrollbars: they float over the page and take no width, so the header and the player bar run the full
// window width instead of being cut by a scrollbar gutter.
app.commandLine.appendSwitch("enable-features", "OverlayScrollbar");
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", moveDataFolder(app.getPath("appData")));
const data = app.getPath("userData");
const prefsFile = path.join(data, "desktop.json");

let backend = null;
let port = 0;
let win = null;
let quitting = false;

// ---------------------------------------------------------------------------------------------- preferences

/** Desktop-only choices the backend cannot hold itself: the local music folder (null = no folder of its own) and
 *  the port of the last start (the page's own storage, offline tracks included, belongs to that address). */
function prefs() {
  try {
    const p = JSON.parse(fs.readFileSync(prefsFile, "utf8"));
    return {
      libraryDir: typeof p.libraryDir === "string" && p.libraryDir ? p.libraryDir : null,
      port: Number.isInteger(p.port) && p.port > 1024 && p.port < 65536 ? p.port : null,
    };
  } catch {
    return { libraryDir: null, port: null };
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

async function startBackend() {
  port = await stablePort();
  const cache = path.join(data, "cache");
  fs.mkdirSync(cache, { recursive: true });
  const { libraryDir } = prefs();
  // yt-dlp updated at the last start (see updateYtDlp) shadows the shipped one; without it, the shipped one runs.
  const pylib = path.join(data, "pylib");
  const env = {
    ...process.env,
    CACHE_DIRECTORY: cache,
    AMETONE_LAUNCH_TOKEN: TOKEN,
    PYTHONPATH: [fs.existsSync(path.join(pylib, "yt_dlp")) ? pylib : null, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
  };
  delete env.SAVE_DIRECTORY;
  if (libraryDir) env.SAVE_DIRECTORY = libraryDir;
  const cmd = envOld("BACKEND")
    ? [envOld("BACKEND"), [String(port)], {}]
    : [envOld("PYTHON") || "python3", ["-m", "uvicorn", "ametone.app:app", "--app-dir", "backend", "--host", "127.0.0.1", "--port", String(port)], { cwd: REPO }];
  const log = fs.openSync(path.join(data, "backend.log"), "a");
  const child = spawn(cmd[0], cmd[1], { ...cmd[2], env, stdio: ["ignore", log, log] });
  backend = child;
  child.on("error", () => {});
  child.on("exit", (code) => {
    if (backend === child) backend = null;
    if (!quitting && !child.stopping && win) {
      dialog.showErrorBox("Ametone", `The Ametone backend stopped (exit code ${code}). See ${path.join(data, "backend.log")}.`);
      app.quit();
    }
  });
  for (let i = 0; i < 120; i++) {
    if ((await get("/config")) === 200) return;
    if (!backend) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`The backend did not start. See ${path.join(data, "backend.log")}.`);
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

/** Keep yt-dlp current: install the latest stable release into app data, used from the next start on. */
function updateYtDlp() {
  if (envOld("NO_YTDLP_UPDATE")) return;
  const py = envOld("PYTHON") || "python3";
  const target = path.join(data, "pylib.new");
  fs.rmSync(target, { recursive: true, force: true });
  const p = spawn(py, ["-m", "pip", "install", "--quiet", "--disable-pip-version-check", "--upgrade", "--no-deps", "--target", target, "yt-dlp"], { stdio: "ignore" });
  p.on("error", () => {});
  p.on("exit", (code) => {
    if (code !== 0 || !fs.existsSync(path.join(target, "yt_dlp"))) return fs.rmSync(target, { recursive: true, force: true });
    const dest = path.join(data, "pylib");
    fs.rmSync(dest + ".old", { recursive: true, force: true });
    if (fs.existsSync(dest)) fs.renameSync(dest, dest + ".old");
    fs.renameSync(target, dest);
    fs.rmSync(dest + ".old", { recursive: true, force: true });
  });
}

// ---------------------------------------------------------------------------------------------------- window

async function openWindow() {
  const url = `http://127.0.0.1:${port}/`;
  await session.defaultSession.cookies.set({ url, name: COOKIE, value: TOKEN, httpOnly: true, sameSite: "strict" });
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 360, minHeight: 400, backgroundColor: "#111318", title: "Ametone", show: false,
    icon: fs.existsSync(ICON) ? ICON : undefined,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  win.setMenuBarVisibility(false);
  win.once("ready-to-show", () => win.show());
  // Links to other sites open in the system browser; the window only ever shows the local backend.
  win.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https?:/.test(u)) shell.openExternal(u); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, u) => { if (!u.startsWith(url)) { e.preventDefault(); if (/^https?:/.test(u)) shell.openExternal(u); } });
  win.on("closed", () => { win = null; });
  watchRenderer(win);
  await win.loadURL(url);
}

// Page errors and crashes go to renderer.log beside backend.log (2026-12-02: a blank window left no trace). A page
// whose process died is reloaded rather than left blank.
function watchRenderer(w) {
  const file = path.join(data, "renderer.log");
  const note = (line) => { try { fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`); } catch { /* disk full: ignore */ } };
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

async function restart() {
  const old = win;
  await stopBackend();
  await startBackend();
  if (old) {
    await session.defaultSession.cookies.set({ url: `http://127.0.0.1:${port}/`, name: COOKIE, value: TOKEN, httpOnly: true, sameSite: "strict" });
    await old.loadURL(`http://127.0.0.1:${port}/#/settings`);
  }
}

// ------------------------------------------------------------------------------------------------------- IPC

ipcMain.handle("library:get", () => prefs());
ipcMain.handle("library:choose", async () => {
  const r = await dialog.showOpenDialog(win, { title: "Music folder", properties: ["openDirectory", "createDirectory"] });
  return r.canceled ? null : r.filePaths[0];
});
/** null = use an Ametone server (remote mode, configured on the Settings page); a path = own this folder. */
ipcMain.handle("library:set", async (_e, dir) => {
  if (dir !== null && (typeof dir !== "string" || !path.isAbsolute(dir))) throw new Error("Choose a folder");
  savePrefs({ ...prefs(), libraryDir: dir });
  await restart();
  return prefs();
});

// A network change re-probes the library server's addresses at once (home first).
let online = null;
setInterval(() => {
  const now = net.isOnline();
  if (online !== null && now !== online && backend) post("/remote/probe");
  online = now;
}, 3000);

// ---------------------------------------------------------------------------------------------------- start

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    try {
      await startBackend();
      await openWindow();
      updateYtDlp();
    } catch (e) {
      dialog.showErrorBox("Ametone", String(e.message || e));
      app.quit();
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (e) => {
    if (quitting || !backend) return;
    e.preventDefault();
    quitting = true;
    stopBackend().then(() => app.quit());
  });
}
