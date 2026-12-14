# Desktop App

The desktop app (Linux) keeps a library in a folder on your computer. It runs its own private server inside: nothing
listens on the network, and only its window can use it. To use a server's library instead, see
[Desktop App With a Server](desktop-with-server.md).

## Install

Every release has these attached (Releases on GitHub):

- **AppImage**: `Ametone-<version>-x86_64.AppImage`. Make it executable and run it:
  `chmod +x Ametone-*.AppImage && ./Ametone-*.AppImage`. It brings its own Python, ffmpeg and Deno.
- **Flatpak**: `Ametone-<version>-x86_64.flatpak`. `flatpak install --user Ametone-*.flatpak`, then start Ametone
  from your app menu or with `flatpak run io.github.sadigaxund.Ametone`. It can open your Music and Downloads
  folders; any other folder through the system's folder picker.
- **Nix**: `nix run github:sadigaxund/Ametone/latest#ametone-desktop`, or
  `nix profile add github:sadigaxund/Ametone/latest#ametone-desktop` for the app menu; `nix profile upgrade ametone-desktop`
  updates it to the newest release. In a flake, put `github:sadigaxund/Ametone/latest` in your inputs and update with
  `nix flake update ametone`. `latest` always points at the newest release, never at work that is not released yet;
  a tag in its place (`github:sadigaxund/Ametone/v2026.12.8`) stays on that release.
- **Tarball**: `ametone-desktop-<version>-linux-x64.tar.gz` holds the app without Python, ffmpeg or Deno, for
  packaging it your own way. It runs with `./ametone` when `python3` has the server's packages
  (`pip install -r packaging/requirements.txt` from the source) and `ffmpeg` is on the path.

## First Start

The app asks where your music is: **This Computer** (choose a music folder) or **Ametone Server**
([Desktop App With a Server](desktop-with-server.md)). Settings › Library changes it later. Going from a folder to a
server leaves the folder and its files as they are. Imports, effects, playlists and stats work as on a server; the library is yours alone (no accounts).

Links and search come from plugins, added in Settings › Plugins: see [Plugins](plugins.md).

## Its Files

The app keeps its settings, cache and offline copies in `~/.config/ametone-desktop` (the Flatpak:
`~/.var/app/io.github.sadigaxund.Ametone/config/ametone-desktop`). Started with `--user-data-dir=<folder>`, it uses
that folder instead: two copies with different folders run side by side, each with its own library choice, logs and
offline copies (for example a second library, or a copy built from the source beside the installed one). Copies that
share a folder run one at a time: starting a second brings the first forward. `desktop.json` there names the library folder, or
`null` for a server; edit it only while the app is closed. `backend.log`, `backend-start.log` (what the server printed while starting, and its last output if it ever stops by itself) and `renderer.log` hold what went wrong. Each rotates at 10 MB and keeps 3 old files (`AMETONE_LOG_MAX_MB`, `AMETONE_LOG_KEEP`).

The library itself is the folder you chose: back it up like a server's ([Backup and Restore](backup-and-restore.md)).
