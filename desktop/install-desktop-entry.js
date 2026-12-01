// Usage: YOUTIFY_PYTHON=<python with the project installed> npm run install-desktop-entry
// Installs a "Youtify" launcher for this checkout into ~/.local/share (menu entry + icon), so the app shows up in
// the app menu and alt-tab with its icon. The Nix package ships its own entry; this is for running from the repo.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const share = path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"));
const icon = path.join(share, "icons", "hicolor", "512x512", "apps", "youtify.png");
const entry = path.join(share, "applications", "youtify.desktop");
const electron = path.join(__dirname, "node_modules", "electron", "dist", "electron");
// The backend's Python (needs the project's packages: pip install . in the repo). Default: python3 on PATH.
const python = process.env.YOUTIFY_PYTHON || "python3";
fs.mkdirSync(path.dirname(icon), { recursive: true });
fs.mkdirSync(path.dirname(entry), { recursive: true });
fs.copyFileSync(path.join(__dirname, "..", "frontend", "public", "icon-rounded-512.png"), icon);
fs.writeFileSync(entry, `[Desktop Entry]
Type=Application
Name=Youtify
Comment=Music library and YouTube audio downloader
Exec=env YOUTIFY_PYTHON=${python} ${electron} ${__dirname}
Icon=youtify
StartupWMClass=youtify
Categories=AudioVideo;Audio;Player;
`);
console.log(`Installed ${entry} and ${icon}`);
