# Desktop app

Electron shell, modes, local backend, nix.

- **DSK-01** The desktop app is an Electron window around the same Python backend, Linux only for now, one library at a time. _(source: owner msg 2026-11-29 08:47; docs/desktop-and-storage.md)_ _(code: desktop/main.js, flake.nix)_
- **DSK-02** Two modes chosen at first start and switchable in Settings: This Computer (runs its own server on a folder, used exactly as picked) or Connect to a Server (pure client). A "Process here, send there" use is allowed: rendering and effects run locally and the finished file is uploaded to the library owner. _(source: owner msg 2026-12-04; docs/next-round-design.md)_ _(code: desktop/main.js, backend/ametone/remote.py)_
- **DSK-03** The window uses the whole screen with no black gap; the logo is the rounded-corner version. _(source: owner msg 2026-11-29, 2026-12-01)_ _(code: desktop/main.js)_
- **DSK-04** One library has exactly one owner that writes to it; others read through its API. _(source: docs/desktop-and-storage.md)_ _(code: backend/ametone/remote.py)_
- **DSK-05** The shell keeps one port in desktop.json so page storage (offline copies) survives restarts; the desktop uses the same offline engine as a browser. _(source: AGENTS.md; docs/desktop-and-storage.md)_ _(code: desktop/main.js)_
- **DSK-06** The backend listens on 127.0.0.1 and requires a random per-launch token from the window. _(source: docs/desktop-and-storage.md; AGENTS.md)_ _(code: desktop/main.js)_
- **DSK-07** Switching library mode restarts the app's server and reloads the window itself; a server found down reloads without the user reopening the app. _(source: owner msg 2026-12-03 21:00; docs/plan.md §1)_ _(code: desktop/main.js)_
- **DSK-08** Source plugins are installed by the backend itself (Settings › Plugins), into its cache folder; there is no separate updater. _(source: AGENTS.md)_ _(code: backend/ametone/plugins.py)_
- **DSK-09** Nix is for the desktop app only; the server runs in Docker. The flake output is `ametone-desktop`; after changing `package-lock.json` update `npmDepsHash`. _(source: AGENTS.md; docs/desktop-and-storage.md)_ _(code: flake.nix)_
- **DSK-10** A desktop in This Computer mode with ffmpeg available can use effects in Import (not disabled). _(source: owner msg 2026-12-04 22:08)_ _(code: frontend/src/features/download/)_
- **DSK-11** Desktop file associations let a double-click play an audio file once, offering Add to Library (later). _(source: docs/next-round-design.md)_ _(code: NOT FOUND (agreed for later))_
- **DSK-12** The desktop app's own server has no sign-in, whatever its library folder holds: a folder used before by a server with accounts (its `.ametone/auth.json`) does not make the window ask for a sign-in or refuse plugin installs; only the window with the launch token is let in (2026-12-10: it showed a sign-in no one could pass). _(code: backend/ametone/auth.py `enabled`)_
