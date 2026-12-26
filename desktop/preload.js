// The only bridge between the UI and the desktop shell: the library folder choice (Settings > Library).
// Everything else goes through the backend's HTTP API, as in a browser.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("ametoneDesktop", {
  /** Started with --performance: Performance Mode is on for this start. */
  performance: process.argv.includes("--ametone-performance"),
  /** { libraryDir: string | null }: null means an Ametone server (or no library yet). */
  getLibrary: () => ipcRenderer.invoke("library:get"),
  /** Opens a folder picker; resolves to the path or null. */
  chooseFolder: () => ipcRenderer.invoke("library:choose"),
  /** Saves the choice and restarts the backend; the window reloads on Settings, or on the Library (`view`). */
  setLibrary: (dir, view) => ipcRenderer.invoke("library:set", dir, view),
  /** Where a dropped or picked file is on disk ("" when it has no path), for Delete After Import. */
  pathForFile: (file) => { try { return webUtils.getPathForFile(file) || ""; } catch { return ""; } },
  /** Delete After Import: delete these originals; never one inside the library folder. */
  deleteFiles: (paths) => ipcRenderer.invoke("files:delete", paths),
  /** An audio file opened with the app: `onFile` calls back for each new one, `fileWaiting` says one came before the page. */
  onFile: (fn) => { ipcRenderer.on("file:opened", () => fn()); },
  fileWaiting: () => ipcRenderer.invoke("file:waiting"),
  /** Its path, name, details and bytes (no bytes when it is a track of the library). */
  readFile: () => ipcRenderer.invoke("file:read"),
  /** The window and taskbar icon in the chosen Colour: a PNG data URL, or null for the default. */
  setIcon: (dataUrl) => ipcRenderer.invoke("window:icon", dataUrl),
  /** Keep Playing When Closed: { on, can } (can: the desktop shows app icons in its bar), and the switch. */
  getKeepPlaying: () => ipcRenderer.invoke("tray:get"),
  setKeepPlaying: (on) => ipcRenderer.invoke("tray:set", on),
  /** The small player: `onMini` when the icon was pressed, `showMini` once it is drawn (its height), `hideMini`, `showApp`. */
  onMini: (fn) => { ipcRenderer.on("mini:open", () => fn()); },
  showMini: (height) => ipcRenderer.invoke("mini:show", height),
  hideMini: () => ipcRenderer.invoke("mini:hide"),
  showApp: () => ipcRenderer.invoke("window:show"),
});
