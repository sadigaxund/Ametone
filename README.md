<div align="center">

<img src="frontend/src/assets/logo.svg" width="128" height="128" alt="Ametone logo" />

# Ametone

*Your own music library, on your own server, in every browser you own*

[![Docker image](https://img.shields.io/docker/v/sakhund/ametone?sort=semver&style=flat-square&label=docker&color=38bdf8)](https://hub.docker.com/r/sakhund/ametone)
[![Docker pulls](https://img.shields.io/docker/pulls/sakhund/ametone?style=flat-square&color=38bdf8)](https://hub.docker.com/r/sakhund/ametone)
[![Build](https://img.shields.io/github/actions/workflow/status/sadigaxund/Ametone/docker-image.yml?style=flat-square&label=build)](https://github.com/sadigaxund/Ametone/actions/workflows/docker-image.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg?style=flat-square)](LICENSE)
<!-- ![Platform](https://img.shields.io/badge/platform-web%20%7C%20linux%20%7C%20android-lightgrey.svg?style=flat-square) -->

[Install](#install) • [What it does](#what-it-does) • [How it works](#how-it-works) • [Configuration](#configuration)

</div>

Ametone keeps your music in plain files on your own disk and plays it everywhere. Bring in a track from a link or a file, shape its sound, tag it, and save it. Then play it from any phone, tablet or computer, online or off.

<p align="center">
  <img src="docs/screenshots/library-live.webp" alt="The Library with rain, ripples and mist moving behind it, a track playing in the panel" width="100%" />
  <br>
  <em>Browse by album, artist, genre or year. Rain, mist and optional background sound when the music stops.</em>
</p>

> [!TIP]
> Try it on a made-up library first: `python backend/main.py --demo` starts with 32 tracks and a year of listening.

## Install

**Docker** (a server, a NAS, any Linux box)

```console
docker run -d --name ametone -p 8000:8000 \
  -v /path/to/music:/music \
  -v /path/to/cache:/cache \
  -e SAVE_DIRECTORY=/music \
  -e PUID=$(id -u) -e PGID=$(id -g) \
  sakhund/ametone:latest
```

Open `http://localhost:8000`. With Compose, edit the paths in [`docker-compose.yml`](docker-compose.yml) and run `docker compose up -d`.

**First start:** open the server in a browser on your home network. It shows only a setup card until you create the admin account, with the setup code the server prints at the start (`docker logs ametone`). **Continue without accounts** (same code) or `AMETONE_AUTH=off` runs it with no sign-in instead, for a server that stays on your home network.

**Links and search** come from source plugins. Ametone itself imports audio files; add source plugins with `-e AMETONE_PLUGINS=<package name or Git address>` to fetch from links and search, for example `https://github.com/sadigaxund/ametone-spotdl` for Spotify links. Plugins install themselves on start and are listed in **Settings › Plugins**.

**Desktop app** (Linux, with Nix)

```console
nix run github:sadigaxund/Ametone#ametone-desktop
```

`nix profile install github:sadigaxund/Ametone#ametone-desktop` adds it to your app menu. It brings its own Python, ffmpeg and Electron. The app keeps its library in a folder on your computer, or uses your Ametone server.

**Python** (Python 3.11+ and ffmpeg)

```console
git clone https://github.com/sadigaxund/Ametone.git && cd Ametone
pip install .
ametone --save-dir ~/Music
```

The UI is prebuilt into the Docker image and the Nix package. From a checkout, build it once with `cd frontend && npm ci && npm run build`.

> [!TIP]
> Serve Ametone over HTTPS (`tailscale serve`, or a reverse proxy with a certificate). Phones then get lock-screen controls, offline copies and the home-screen install.

## What it does

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/download.webp" alt="Effects and metadata while saving a track" /></td>
    <td width="50%"><img src="docs/screenshots/stats.webp" alt="Stats: stories, totals and a year of listening" /></td>
  </tr>
  <tr>
    <td><sub>Shape the sound while it plays, then tag and save.</sub></td>
    <td><sub>Stories and totals from your own listening, kept on your server.</sub></td>
  </tr>
</table>

**Save**

- Bring in a track from a link, a search or an audio file you drop in.
- Cut it to a time range, and save as MP3 320, FLAC or WAV in one encode.
- Tag title, artist, album, genre, year, cover art and any field you invent.

**Shape**

- Five effect groups: Tone, Enhance, Space, Speed and Output, each with its own on/off switch.
- Looks apply a whole sound in one click: Slowed + Reverb, Nightcore, 8D Audio, Concert and more. Save your own.
- The preview changes in place while it plays, with no gap. The saved file sounds exactly like the preview.

**Play**

- Browse by album, artist, genre, year or any tag you pin.
- Manual playlists, and dynamic ones built from rules like "played 10+ times" or "not heard in 3 months".
- Shuffle, repeat, a queue and a sleep timer. Media keys and lock-screen controls on Linux and Android.
- Pick up on another device: start on the computer, pause from the phone.

**Keep**

- Every track stays a normal audio file in your folder. Other players, like Jellyfin, read the same files.
- Each browser keeps the tracks you choose for offline play, downloaded in the background.
- Favourite and recent tracks are mirrored to the SSD, so the music disk can sleep.
- A desktop app or a second server can use the library of your main server, over the LAN first and the internet second.

**Feel**

- Fog behind the page, in Rain Blue or the playing cover's colours, that brightens on the loud moments of a track.
- Rain and ripples, or none of it. Everything rests when the window is hidden.
- Background sound while no music plays: nine mixes of rain, waves, wind and fire, fading out when a track starts.

<details>
<summary><b>Phone screenshots</b></summary>
<br>
<p align="center">
  <img src="docs/screenshots/mobile-library.webp" width="240" alt="Library on a phone" />
  <img src="docs/screenshots/mobile-player.webp" width="240" alt="The player on a phone" />
  <img src="docs/screenshots/mobile-stats.webp" width="240" alt="Stats on a phone" />
</p>
</details>

## How it works

One small server owns the library. It serves the web app, so every device opens the same address and nothing needs installing.

Your music folder holds the audio files and a hidden `.ametone/` folder. That folder keeps each track's details, playlists, stats and the original source, so a track can be re-rendered without fetching it again. The database lives in the cache folder and is rebuilt from `.ametone/` whenever it is missing.

The effect preview plays 2-second lossless segments on one audio clock. The server renders them in 10-second chunks around the playhead, through the same filter graph the export uses. A change starts the new mix at the same sample and crossfades to it. The design notes are in [`docs/`](docs/).

### Ways to run it

| Setup | What it is | Where the music lives |
|---|---|---|
| **Server** (Docker, Python) | One server owns the library and serves the app to every device. | Its music folder (`SAVE_DIRECTORY`). |
| **Server without a library** | No music folder: imports render on the server and download to the browser. | Nowhere on the server. |
| **Desktop app, own folder** | The app runs its own private server for one computer. | A folder on that computer. |
| **Desktop app, with a server** | The app shows your server's library; imports render on the computer and upload to the server. Offline copies are kept on the computer. | The server. |
| **Android app, phone only** | No server: the app plays and tags the files in one Music Folder on the phone. | The phone's Music Folder. |
| **Android app, with a server** | The app shows your server's library and keeps offline copies; the phone's Music Folder shows beside it as Music Folder. | The server, plus the phone's folder. |
| **Web client** (`npm run build:client`) | The full app on any static host, asking for your server's address. | The server. |
| **Demo** (`python backend/main.py --demo`) | A made-up library with a year of listening, in the cache folder. | A throwaway folder. |

Storage has three places: **Library** (your music folder and its `.ametone/` folder: back it up), **Cache** (disposable: index, hot copies, Compact copies, preview pieces; rebuilt when lost) and **This Device** (offline copies in a browser or app). Hot copies are made only when the cache is on another drive than the library.

Behind a login proxy such as Cloudflare Access, give each server address its **Extra Headers** (Settings › Library › Server Addresses, or Extra Headers on the app's connect screen); the Cloudflare Access preset fills in the two header names.

**Accounts.** The first account is the admin (it needs the setup code from the server's log). Admins add people as **Editors** (import, edit and delete tracks) or **Listeners** (play, with their own playlists, Favorites and share links). Deleted tracks wait 30 days in the **Trash**.

## Configuration

Settings come from the command line, then environment variables, then the **Settings** page. Cache sizes can be changed on the page; a value set by environment shows there read-only.

| Flag | Environment | Default | Effect |
|---|---|---|---|
| `--save-dir` | `SAVE_DIRECTORY` | none | The music library. Without it, files download to the browser instead. |
| `--cache-dir` | `CACHE_DIRECTORY` | `~/.cache/ametone` | Working files and the database. `/cache` in Docker. |
| | `HOT_CACHE_GB` | `2` | SSD space for favourite and recent tracks. |
| | `PREVIEW_CACHE_GB` | `2` | Space for rendered effect previews. |
| | `REMOTE_URLS` | none | Use another Ametone server's library: its addresses, tried in order, comma-separated. |
| | `REMOTE_ACCESS_ID`, `REMOTE_ACCESS_SECRET` | none | A Cloudflare Access service token for those addresses. |
| | `PUID`, `PGID` | `568` | Docker only. The user and group that own written files. |
| | `AMETONE_PLUGINS` | none | Source plugins to install, space-separated, as package names (from PyPI), Git or zip links, e.g. `https://github.com/sadigaxund/ametone-spotdl`. They live in the cache folder. |
| | `AMETONE_ALLOW_PLUGIN_INSTALL` | `0` | `1` lets **Settings › Plugins** add, update and remove plugins from any device (that runs code on the server; until sign-in exists it is allowed only from the server's own machine). |
| | `AMETONE_SETUP_CODE` | random | The one-time code for the first start (the admin account, or Continue without accounts). Without it a new code is printed in the log at every start. |
| | `AMETONE_ADMIN_USER`, `AMETONE_ADMIN_PASSWORD_FILE` | none | Set the server up from files: the admin account is made at the first start (no setup card) with the password from that file (a Docker secret, say). An existing account is never changed from here. |
| | `AMETONE_REMOTE_HEADERS_FILE` | none | For a server on another server's library: a JSON file of extra headers per address, `{"https://music.example": {"CF-Access-Client-Id": "...", "CF-Access-Client-Secret": "..."}}`. They win over the ones in Settings, which shows their names. |
| | `AMETONE_AUTH` | (on) | `off` runs the server without accounts and skips the first-start setup (anyone who reaches it on a home name can use it). An admin can still be made later in Settings › Account. |
| | `AMETONE_ALLOWED_HOSTS` | (none) | While sign-in is off the server answers only on home names (IP addresses, `localhost`, single names, `.local`, `.lan`, `.home.arpa`, `.internal`) and its Public Address. List other names here, comma-separated. |
| | `YTDLP_AUTO_UPDATE` | `1` | Docker only. `0` skips looking for plugin updates. |
| | `LIBRARY_WRITE_DELAY` | `15` | Minutes small edits (titles, plays, playlists) wait on the cache disk before they are written to the music disk together; sooner when it is awake anyway. `0` writes each at once. |
| | `LIBRARY_WRITE_BATCH` | `50` | Write the waiting edits once this many have collected. |
| | `SERVE_UI` | `1` | `0` runs the server for the apps only: no web app at its address (share links still work). |
| | `AMETONE_API_DOCS` | `0` | `1` turns on the API pages (`/docs`, `/redoc`, `/openapi.json`), for writing your own client. |
| | `LOG_LEVEL` | `INFO` | Log detail. |

<details>
<summary><b>Desktop app settings</b></summary>
<br>

On first start the app asks where the library is: a folder on this computer, or an Ametone server. **Settings › Library** changes it later, along with the server addresses and the Access token.

Its files live in `~/.config/ametone-desktop`. You can edit them while the app is closed.

```jsonc
// desktop.json: a folder on this computer, or null to use a server
{ "libraryDir": "/home/me/Music" }
```

| Environment | Effect |
|---|---|
| `AMETONE_PYTHON` | The Python that runs the server, from a checkout. The Nix package brings its own. |
| `AMETONE_NO_PLUGIN_UPDATE` | `1` skips looking for plugin updates (for a server without internet). Plugins never update by themselves: **Settings › Plugins** shows a newer release and its Update button. |

From a checkout: `cd desktop && npm install && AMETONE_PYTHON=$(which python) npm start`.

</details>

<details>
<summary><b>Reaching the server from outside (Cloudflare)</b></summary>
<br>

Publish the server with a Cloudflare Tunnel and let Ametone's own sign-in guard it (Settings › Account: make the first account from your home network, with the setup code the server prints in its log at the start, e.g. `docker logs ametone`; strangers cannot make it through the tunnel).

1. **Access:** if the address is behind Cloudflare Access, add a **Bypass** policy (Include: Everyone) for it. The Android app, the web client on another host and guests cannot get through Access's login page, and Ametone's sign-in protects everything but its sign-in page, its own files and share links.
2. **Rate limit:** under Security › WAF › Rate limiting rules, add a rule for URI Path starting with `/auth/`, for example 20 requests per minute per IP, action Block for 10 minutes. Ametone slows password and pairing-code guessing on its own (per address and per account; behind the tunnel it reads `CF-Connecting-IP`); the rule stops floods before they reach your server.

</details>

<details>
<summary><b>Sharing over the internet (Cloudflare)</b></summary>
<br>

A Shared list is opened at `<Public Address>/share/<name>/`. Guests only ever load paths under `/share/`:

1. **Access:** if you keep Cloudflare Access in front of the server anyway, add a Bypass policy (or a separate application) for `your.domain/share/*`.
2. **Cache:** under Caching › Cache Rules, add a rule for URI Path matching `/share/*/api/audio/*` or `/share/*/api/cover/*` or `/share/*/api/playlist-cover`, with **Eligible for cache** and Edge TTL **Use cache-control header if present**. Ametone sends `public, max-age=31536000, immutable` for those answers, and their addresses carry the track's version, so a changed track gets a new address. Each track then leaves your server once per Cloudflare location, not once per guest.

Set **Settings › Sharing › Public Address** to the Cloudflare address, so copied links use it. Copies already in a cache can outlive a link you end; the page and the track list stop at once.

</details>

<details>
<summary><b>The web app on a separate host</b></summary>
<br>

The server serves the web app itself, but you can also host the web app apart from it, on any static host (Cloudflare Pages, GitHub Pages, a plain web server), and point it at your server:

```console
cd frontend && npm ci && npm run build:client    # writes dist-client/
```

Upload `dist-client/`. The page asks for your server's address on its sign-in page and signs in with a token, like the Android app. Everything works as on the server's own page: links, effects, offline copies (they belong to the static site's address).

The server must be on **https** (a page on https cannot reach a plain http address). A Cloudflare Tunnel gives it one: `cloudflared tunnel --url http://localhost:8000` for a quick test, or a named tunnel with your domain. Cloudflare Access in front of the server stops the client (it cannot pass Access's login page): let Ametone through it, see "Reaching the server from outside".

</details>

<details>
<summary><b>Development</b></summary>
<br>

```console
python backend/main.py --save-dir ~/Music    # API on :8000
cd frontend && npm ci && npm run dev          # UI on :5173, proxied to :8000
```

`npm run validate` runs the type check, lint and build. [`AGENTS.md`](AGENTS.md) maps the code.

</details>

## License

[Apache-2.0](LICENSE).
