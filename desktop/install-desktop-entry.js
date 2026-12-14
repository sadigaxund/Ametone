// Usage: AMETONE_PYTHON=<python with the project installed> npm run install-desktop-entry
// Installs an "Ametone Dev" launcher for this checkout into ~/.local/share (menu entry + icon), so the app shows up in
// the app menu and alt-tab with its icon. The Nix package ships its own "Ametone" entry. This copy keeps its own data
// folder (~/.config/ametone-desktop-dev), so it runs beside an installed app without sharing its library choice, logs
// or one-copy lock (owner 2026-12-14).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const share = path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"));
const icon = path.join(share, "icons", "hicolor", "512x512", "apps", "ametone.png");
const entry = path.join(share, "applications", "ametone-dev.desktop");
// The entry this script wrote before 2026-12-14, under the installed app's name: removed when it is this checkout's.
const old = path.join(share, "applications", "ametone.desktop");
const data = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "ametone-desktop-dev");
const electron = path.join(__dirname, "node_modules", "electron", "dist", "electron");
// The backend's Python (needs the project's packages: pip install . in the repo). Default: python3 on PATH.
const python = process.env.AMETONE_PYTHON || "python3";
fs.mkdirSync(path.dirname(icon), { recursive: true });
fs.mkdirSync(path.dirname(entry), { recursive: true });
fs.copyFileSync(path.join(__dirname, "..", "frontend", "public", "icon-rounded-512.png"), icon);
fs.writeFileSync(entry, `[Desktop Entry]
Type=Application
Name=Ametone Dev
Comment=Ametone from this checkout, with its own data folder
Exec=env AMETONE_PYTHON=${python} ${electron} ${__dirname} --user-data-dir=${data}
Icon=ametone
StartupWMClass=ametone
Categories=AudioVideo;Audio;Player;
`);
if (fs.existsSync(old) && fs.readFileSync(old, "utf8").includes(__dirname)) {
  fs.rmSync(old);
  console.log(`Removed ${old} (it started this checkout under the installed app's name)`);
}
console.log(`Installed ${entry} and ${icon}`);
