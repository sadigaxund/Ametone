# Desktop App

The desktop app (Linux) keeps a library in a folder on your computer. It runs its own private server inside: nothing
listens on the network, and only its window can use it. To use a server's library instead, see
[Desktop App With a Server](desktop-with-server.md).

## Install

Every release has these attached (Releases on GitHub), except Nix, which installs straight from the repository.

**AppImage** (`Ametone-<version>-x86_64.AppImage`). It brings its own Python, ffmpeg and Deno. Make it executable and
run it:

```sh
chmod +x Ametone-*.AppImage
./Ametone-*.AppImage
```

**Flatpak** (`Ametone-<version>-x86_64.flatpak`). It can open your Music and Downloads folders, and any other folder
through the system's folder picker. Install it, then start Ametone from your app menu or with the second line:

```sh
flatpak install --user Ametone-*.flatpak
flatpak run io.github.sadigaxund.Ametone
```

**Nix.** `latest` always points at the newest release, never at work that is not released yet. Run it once:

```sh
nix run github:sadigaxund/Ametone/latest#ametone-desktop
```

Install it, so it is in your app menu, and update it later:

```sh
nix profile add github:sadigaxund/Ametone/latest#ametone-desktop
nix profile upgrade ametone-desktop
```

In a flake, add it to your inputs and to your packages, and update it with `nix flake update ametone`:

```nix
inputs.ametone.url = "github:sadigaxund/Ametone/latest";
# in home.packages or environment.systemPackages:
inputs.ametone.packages.${pkgs.stdenv.hostPlatform.system}.default
```

A tag in place of `latest` (`github:sadigaxund/Ametone/v2026.12.11`) stays on that release.

**Tarball** (`ametone-desktop-<version>-linux-x64.tar.gz`). The app without Python, ffmpeg or Deno, for packaging it
your own way. It runs when `python3` has the server's packages and `ffmpeg` is on the path:

```sh
pip install -r packaging/requirements.txt   # from the source, into the Python that runs it
./ametone
```

## First Start

The app asks where your music is: **This Computer** (choose a music folder) or **Ametone Server**
([Desktop App With a Server](desktop-with-server.md)). Settings › Library changes it later. Going from a folder to a
server leaves the folder and its files as they are. Imports, effects, playlists and stats work as on a server; the library is yours alone (no accounts).

Links and search come from plugins, added in Settings › Plugins: see [Plugins](plugins.md).

## Opening Audio Files

In your file manager, open an audio file with Ametone (Open With). It plays at once, and nothing is added to your
library. To keep it, press **Import** beside its title. The AppImage and the tarball are offered there only once they
have an app menu entry.

## Keep Playing When Closed

Off at first. Turn on Settings › Playback › **Keep Playing When Closed** and closing the window only hides it: the music
plays on, and Ametone's icon stays in your desktop's bar.

- **Click the icon** for a small player with the cover, the seek bar and the buttons. The window icon beside the heart
  opens Ametone again. On GNOME a single click opens the icon's menu: choose **Small Player** there, or double-click.
- **Quit** in the icon's menu ends the app. It asks first when a track in the editor has unsaved changes.
- Starting Ametone again also brings the window back.

The switch is grey when your desktop shows no app icons. GNOME needs the
[AppIndicator extension](https://extensions.gnome.org/extension/615/appindicator-support/); KDE Plasma and most others
show them already.

## Its Files

The app keeps its settings, cache and offline copies in `~/.config/ametone-desktop` (the Flatpak:
`~/.var/app/io.github.sadigaxund.Ametone/config/ametone-desktop`). Started with `--user-data-dir=<folder>`, it uses
that folder instead: two copies with different folders run side by side, each with its own library choice, logs and
offline copies (for example a second library, or a copy built from the source beside the installed one). Copies that
share a folder run one at a time: starting a second brings the first forward. `desktop.json` there names the library folder, or
`null` for a server; edit it only while the app is closed. `backend.log`, `backend-start.log` (what the server printed while starting, and its last output if it ever stops by itself) and `renderer.log` hold what went wrong. Each rotates at 10 MB and keeps 3 old files (`AMETONE_LOG_MAX_MB`, `AMETONE_LOG_KEEP`).

On a slow computer, `--performance` starts it with Performance Mode on (Settings › Display): no background, blur or
animations.

The library itself is the folder you chose: back it up like a server's ([Backup and Restore](backup-and-restore.md)).

Keys, and moving with the arrows after Tab: [Keyboard](server.md#keyboard).
