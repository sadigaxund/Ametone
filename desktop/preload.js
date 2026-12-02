// The only bridge between the UI and the desktop shell: the library folder choice (Settings > Library).
// Everything else goes through the backend's HTTP API, as in a browser.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ametoneDesktop", {
  /** { libraryDir: string | null }: null means an Ametone server (or no library yet). */
  getLibrary: () => ipcRenderer.invoke("library:get"),
  /** Opens a folder picker; resolves to the path or null. */
  chooseFolder: () => ipcRenderer.invoke("library:choose"),
  /** Saves the choice and restarts the backend; the window reloads on Settings. */
  setLibrary: (dir) => ipcRenderer.invoke("library:set", dir),
});
