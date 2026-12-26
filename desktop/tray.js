// Keep Playing When Closed (DSK-25): closing the window hides it, Ametone's icon in the system bar opens the small player.
const { app, BrowserWindow, Menu, Tray, nativeImage, screen } = require("electron");
const { execFile } = require("node:child_process");

/** The small window the page draws the player into (features/mini/MiniWindow.tsx); its height comes from the page. */
const MINI = "ametone-mini";
const WIDTH = 320;

let tray = null;
let mini = null;
let hiddenAt = 0;
let image = null;
let leaving = false; // Quit was chosen: the window really closes
let win = () => null;
let keep = () => false;

/** Is there a system bar that shows app icons? Without one a hidden window could not be brought back. Not known: yes. */
function barThere() {
  const ask = (cmd, args, yes, no) => new Promise((r) => execFile(cmd, args, { timeout: 2000 }, (e, out) => r(e ? null : yes.test(out) ? true : no.test(out) ? false : null)));
  const name = "org.kde.StatusNotifierWatcher", bus = "org.freedesktop.DBus";
  return ask("gdbus", ["call", "--session", "--dest", bus, "--object-path", "/", "--method", `${bus}.NameHasOwner`, name], /true/, /false/)
    .then((a) => a ?? ask("busctl", ["--user", "call", bus, "/", bus, "NameHasOwner", "s", name], /true/, /false/))
    .then((a) => a ?? ask("dbus-send", ["--session", `--dest=${bus}`, "--print-reply", "/", `${bus}.NameHasOwner`, `string:${name}`], /true/, /false/))
    .then((a) => a ?? true);
}

function showWindow() {
  const w = win();
  if (!w) return;
  hideMini();
  if (w.isMinimized()) w.restore();
  w.show();
  w.focus();
}

const hideMini = () => {
  if (!mini || !mini.isVisible()) return;
  hiddenAt = Date.now();
  mini.hide();
};

/** A press on the icon: the small player, a second press closes it. */
function pressed() {
  const w = win();
  if (!w) return;
  // The press took the focus from the small player, which closed it just now.
  if ((mini && mini.isVisible()) || Date.now() - hiddenAt < 300) return hideMini();
  w.webContents.send("mini:open");
}

/** Beside the pointer, inside the screen (on Wayland the desktop decides the place). */
function place() {
  const at = screen.getCursorScreenPoint(), area = screen.getDisplayNearestPoint(at).workArea, [w, h] = mini.getSize();
  const x = Math.min(Math.max(at.x - Math.round(w / 2), area.x + 8), area.x + area.width - w - 8);
  const y = at.y < area.y + area.height / 2 ? area.y + 8 : area.y + area.height - h - 8;
  mini.setPosition(x, y);
}

function quit() {
  leaving = true;
  const w = win();
  if (!w) return app.quit();
  w.close(); // asks about unsaved changes; Stay keeps the app
}

function setImage(img) {
  image = img && !img.isEmpty() ? img.resize({ width: 48, height: 48, quality: "best" }) : image;
  if (tray && image) tray.setImage(image);
}

/** The icon while the setting is on, none while it is off. */
function apply() {
  if (keep() && !tray) {
    tray = new Tray(image ?? nativeImage.createEmpty());
    tray.setToolTip("Ametone");
    tray.on("click", pressed);
    // GNOME opens the menu on a single click and presses the icon on a double one, so the small player is its first line.
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: "Small Player", click: () => { hiddenAt = 0; if (!mini?.isVisible()) pressed(); } }, { label: "Open Ametone", click: showWindow }, { type: "separator" }, { label: "Quit", click: quit },
    ]));
    app.ametoneTray = tray;
    app.ametoneQuit = quit;
  } else if (!keep() && tray) {
    tray.destroy();
    tray = null;
  }
}

/** `window`: the app's window, `on`: is the setting on, `save`: keeps it, `icon`: the picture's file. */
function setup({ window, on, save, icon, handle }) {
  win = window;
  keep = on;
  image = nativeImage.createFromPath(icon).resize({ width: 48, height: 48, quality: "best" });
  handle("tray:get", async () => ({ on: keep(), can: await barThere() }));
  handle("tray:set", (_e, v) => { save(v === true); apply(); });
  handle("mini:show", (_e, height) => {
    if (!mini) return;
    mini.setContentSize(WIDTH, Math.min(900, Math.max(100, Math.round(Number(height)) || 480)));
    if (mini.isVisible()) return;
    place();
    mini.show();
    mini.focus();
  });
  handle("mini:hide", hideMini);
  handle("window:show", showWindow);
  apply();
}

/** The app's window: closing hides it while the setting is on; it may open the small one and nothing else. */
function watch(w) {
  w.on("close", (e) => {
    if (!keep() || leaving || app.ametoneQuitting) return;
    e.preventDefault();
    w.hide();
  });
  w.webContents.on("will-prevent-unload", () => { leaving = false; });
  w.webContents.on("did-create-window", (child, { frameName }) => {
    if (frameName !== MINI) return;
    mini = child;
    child.setMenuBarVisibility(false);
    child.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    child.webContents.on("will-navigate", (e) => e.preventDefault());
    child.on("blur", hideMini);
    child.on("closed", () => { if (mini === child) mini = null; });
  });
  w.on("closed", () => { if (mini && !mini.isDestroyed()) mini.destroy(); mini = null; });
}

const isMini = (url, frameName) => frameName === MINI && url === "about:blank";
const MINI_WINDOW = {
  action: "allow",
  overrideBrowserWindowOptions: { width: WIDTH, height: 480, useContentSize: true, show: false, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false, resizable: false, minimizable: false, maximizable: false, skipTaskbar: true, alwaysOnTop: true, title: "Ametone", minWidth: 0, minHeight: 0 },
};

module.exports = { setup, watch, showWindow, setImage, isMini, MINI_WINDOW };
