<p align="center">
  <img src="https://github.com/user-attachments/assets/c454b82a-764f-4a34-bc12-95b2d42a25de" alt="Ametone banner" width="100%" />
</p>

<h1 align="center">Ametone</h1>

<p align="center">
  Pull high-quality audio from YouTube, shape it with effects, tag it, and save it — to your device or straight into a self-hosted media library with playlists, smart caching, and offline playback.
</p>

<p align="center">
  <a href="https://hub.docker.com/r/sakhund/ametone"><img src="https://img.shields.io/docker/pulls/sakhund/ametone?style=flat-square" /></a>
  <a href="https://hub.docker.com/r/sakhund/ametone"><img src="https://img.shields.io/docker/v/sakhund/ametone?sort=semver&style=flat-square" /></a>
</p>

---

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/download.webp" alt="Download: live preview with effects"/><br/><sub><b>Download: live preview with effects, coloured by what you heard</b></sub></td>
    <td width="50%"><img src="docs/screenshots/library.webp" alt="Library with now playing"/><br/><sub><b>Library: browse by album, now playing</b></sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/search.webp" alt="Search by keywords or URL"/><br/><sub><b>Search by keywords or URL</b></sub></td>
    <td width="50%"><img src="docs/screenshots/playlist.webp" alt="Playlists"/><br/><sub><b>Playlists with drag-to-reorder</b></sub></td>
  </tr>
</table>

<details><summary>📱 Mobile screenshots</summary>
<br/>
<p align="center">
  <img src="docs/screenshots/mobile-search.webp" width="240" alt="Search"/>
  <img src="docs/screenshots/mobile-download.webp" width="240" alt="Effects"/>
  <img src="docs/screenshots/mobile-library.webp" width="240" alt="Library"/>
  <img src="docs/screenshots/mobile-player.webp" width="240" alt="Player"/>
</p>
</details>

---

## Features

### Audio quality & processing

- **Single-encode pipeline**: the best available source is cached once, then rendered in a single FFmpeg pass to your format (320 kbps MP3, FLAC or WAV), keeping quality close to the original.
- **Effects in five groups**, each with its own on/off switch that keeps your settings:
  - **Tone**: EQ presets (Pop, Rock, Jazz, Classical, Acoustic, Electronic, Podcast, Lo-Fi, Bass Boost, Treble Boost) with an amount slider, plus bass, mid, treble, sub-bass and air.
  - **Enhance**: Restore, Vocal Clarity, Crisp / Air or Warmth / De-harsh at Low / Mid / High, plus denoise and de-ess.
  - **Space**: room, plate or hall reverb, echo, distance, stereo width, 8D rotation, headphone 3D and crossfeed.
  - **Speed**: speed with pitch (nightcore / slowed), tempo with the key kept, or key with the tempo kept.
  - **Output**: loudness (Quiet / Normal / Loud), silence trim, fade in / out, balance and mono.
- **Presets** in one click: Slowed + Reverb, Nightcore, 8D Audio, Concert, Another Room, Underwater.
- **Easy to turn off**: every active effect shows as a pill with an ×; *Turn all off* and *Original* bypass everything.
- **Stable loudness**: a measured, fixed gain plus a true-peak limiter, identical in preview and export.
- **Range select**: clip to a time range; the preview stays full-length.

### Preview

- **Live, seamless preview**: change any effect while the song plays and the new sound blends in at the same moment, with no gap or jump.
- **Any track length**: the server renders 10 s lossless chunks around the playhead, so a 40-minute track starts as fast as a 3-minute one.
- **What you hear is what you get**: the export runs the same filter graph, gain and timing as the preview.
- **Coloured seek bar**: each effect change colours the part you heard with it.

### Metadata

- Auto-fetches cover art, title, artist, and year from the video.
- Multi-value chip tagging for **Artist, Genre, Composer**, and any custom field — each value is its own chip with per-library autocomplete.
- Cover art upload, custom filename, configurable multi-value delimiter (`,` / `|` / `;`).
- Cover art is standardized server-side (JPEG, capped ~1000 px) for consistent display in players like Jellyfin.

### Library *(Server Save mode)*

- Browse, **edit metadata** (re-tags the file in place), **reprocess effects** (rebuilds from the archived original), or delete.
- **Built-in player** — now-playing panel with cover art, seek bar, prev/next through the current filtered list, an *Up next* queue and a sleep timer.
- **OS media integration** — publishes title, artist, album, and cover art to the OS: MPRIS on Linux desktops, lock-screen / notification controls on Android (full controls require HTTPS).
- **Playlists** — manual or dynamic (filter-defined) playlists with cover art and drag-to-reorder; stored as JSON sidecars under `.ametone/playlists/`.
- **Browse by Album / Artist / Genre / Year** — cover-art card grid with a hero view and Play All for each group. Pin any **custom metadata key** (e.g. `Mood`) as an extra group via the **+** tab.
- **Filter & sort** — `field=value` filter chips across any metadata field (including custom tags) with autocomplete, a sort selector, and full-text search.
- **Batch edit** — find-match-alter across the whole library: rename or delete a custom key everywhere, or replace one value with another (per token, so `Sad` inside `Sad|Angry` works), with a live affected-count preview.
- **Segment-aware tracks** — saving different cut ranges of one long video creates separate tracks that share a single archived original; re-saving the same range updates in place and keeps play stats.
- **Discovery & unresolved drop-zone** — adopt audio files added to the save dir outside the app (Settings → *Scan for new files*), or drop files straight into the library. They wait in an **Unresolved** zone until you complete their metadata.
- **Archive** — each save writes a source copy + JSON sidecar under `<save-dir>/.ametone/`, enabling re-render without re-download and index rebuild if the database is lost.
- **SQLite index** — `metadata.db` lives in the cache directory and is rebuilt from sidecars on startup.
- **Mobile-friendly** — Spotify-style layout: collapsible source picker, full-width track list, fixed bottom mini-bar that expands to a full sheet.

### Storage & caching *(Server Save mode)*

- **SSD hot tier** — your most-listened tracks (favorites, most played, most recent) are mirrored from the HDD library into the cache directory; playback serves the SSD copy, so the HDD stays idle. Budget set by `HOT_CACHE_GB` (default 2), synced automatically and on demand from **Settings**.
- **Offline device cache (PWA)** — when served over HTTPS (or localhost), a service worker caches every played track on the device and prefetches the hot set, enabling instant, offline playback. Install Ametone to the Android homescreen via the browser's *Add to Home screen*.
- **Settings view** — hot-tier usage & refresh, device cache usage & clear, plus library maintenance (scan for new files, rebuild index).

### Sources & export

- **YouTube URL or local file** — paste a URL/search term, or drop a local audio file. Uploaded files have their embedded tags and cover art pre-read into the editor.
- **Selectable export format** — Auto / MP3 320 / FLAC / WAV. *Auto* keeps the source's quality: lossless in → FLAC out; lossy in → MP3 320 out.

### Deployment

- **Browser Download** *(default)* — process and download straight to your device.
- **Server Save** — mount a volume and write files directly to a server media library (e.g. Jellyfin, Nextcloud).
- **Split storage** — keep the media library on one disk (`--save-dir`) and the working cache + database on another (`--cache-dir`).
- **Docker** — runs as a non-root user with PUID/PGID mapping for correct file ownership.

---

## How it works

Hitting **Search** caches the best available audio stream once. The preview plays 2 s lossless segments on a single Web Audio clock; the server renders them lazily, in 10 s chunks around the playhead, from the same filter graph the export uses. Changing an effect starts the new mix at the identical sample and crossfades to it. Time-range cuts are applied on export, in a single encode to your chosen format.

---

## Installation

### Option 1: Python (run directly)

**Prerequisites:** Python 3.11+, FFmpeg

```bash
# Install FFmpeg
# Ubuntu/Debian:  sudo apt install ffmpeg
# Fedora:         sudo dnf install ffmpeg
# macOS:          brew install ffmpeg

git clone https://github.com/sadigaxund/Ametone.git
cd Ametone
pip install .

# Browser download mode
python backend/main.py

# Server save mode
python backend/main.py --save-dir ~/Music/Ametone

# Split storage: library on HDD, cache + database on SSD
python backend/main.py --save-dir /mnt/hdd/Music --cache-dir ~/.cache/ametone

# Remote library: use the library of another Ametone server (addresses tried in order)
REMOTE_URLS=http://nas.lan:8000,https://ametone.example.com python backend/main.py

# Demo: a made-up library with a year of listening stats (kept apart from your library)
python backend/main.py --demo
```

After `pip install .` the same commands work as `ametone ...` (for example `ametone --demo`).

Server starts at `http://localhost:8000`.

**Configuration:** the two cache sizes can also be changed on the **Settings** page (stored in `<cache-dir>/settings.json`); an environment variable, when set, wins and shows there as read-only.

| Flag | Env var | Default | Description |
|------|---------|---------|-------------|
| `--save-dir` | `SAVE_DIRECTORY` | *(unset — browser download)* | Media library root; `.ametone/` archive is written here |
| `--cache-dir` | `CACHE_DIRECTORY` | `~/.cache/ametone` | Working cache (previews, downloads) + `metadata.db` |
| — | `PREVIEW_CACHE_GB` | `2` | Size cap of the preview chunk cache (also in **Settings**) |
| — | `HOT_CACHE_GB` | `2` | SSD hot-tier budget for most-listened tracks (in the cache dir; also in **Settings**). In remote mode: the size of the offline copy |
| — | `REMOTE_URLS` | *(unset)* | Remote-library mode, for a backend without `--save-dir`: the owner's addresses, tried in order, comma-separated |
| — | `REMOTE_ACCESS_ID`, `REMOTE_ACCESS_SECRET` | *(unset)* | Cloudflare Access service token, sent to every address |
| — | `YTDLP_AUTO_UPDATE` | `1` | Docker only. Updates yt-dlp on container start; set `0` to skip |
| — | `LOG_LEVEL` | `INFO` | Log verbosity |

---

### Option 2: Docker Hub *(recommended)*

```bash
docker pull sakhund/ametone:latest

# Browser download mode
docker run -d --name ametone -p 8000:8000 sakhund/ametone:latest

# Server save mode
docker run -d --name ametone -p 8000:8000 \
  -v /path/to/music:/music \
  -e SAVE_DIRECTORY=/music \
  -e PUID=$(id -u) \
  -e PGID=$(id -g) \
  sakhund/ametone:latest

# With a separate cache volume (avoids re-downloading sources after container recreate)
docker run -d --name ametone -p 8000:8000 \
  -v /path/to/music:/music \
  -v /path/to/cache:/cache \
  -e SAVE_DIRECTORY=/music \
  -e PUID=$(id -u) \
  -e PGID=$(id -g) \
  sakhund/ametone:latest
```

Or with Docker Compose: edit the paths and ids in [`docker-compose.yml`](docker-compose.yml), then run `docker compose up -d`.

The container defaults `CACHE_DIRECTORY=/cache`. The `.ametone/` archive lives inside `/music`, so the media volume already protects it. Give `/cache` its own host folder. Never share it with another app's cache, because that app's cleanup can delete Ametone's index. Open the UI at `http://localhost:8000`.

---

### Option 3: Build from source

```bash
git clone https://github.com/sadigaxund/Ametone.git
cd Ametone
docker build -t sakhund/ametone:latest .
# Then run with the Option 2 commands above
```

---

### Option 4: Desktop app *(Linux)*

A window around the same backend, running on your computer: previews and exports use its CPU. Its library is a folder on your computer, or a Ametone server (your NAS) reached over the addresses you list, for example the local network first, then the internet through Cloudflare.

**Install with Nix** (adds Ametone to your app menu, with its own Python, ffmpeg, Deno and Electron):

```bash
nix profile install github:sadigaxund/Ametone#ametone-desktop
# try it without installing:
nix run github:sadigaxund/Ametone#ametone-desktop
# update / remove later:
nix profile upgrade ametone-desktop
nix profile remove ametone-desktop
```

**Run from a checkout** (needs Node, ffmpeg, and a Python with the project installed: `pip install .`):

```bash
cd desktop && npm install
AMETONE_PYTHON=/path/to/python npm start
AMETONE_PYTHON=/path/to/python npm run install-desktop-entry   # optional: app-menu launcher for this checkout
```

**Setting up.** On first start the app asks where your library is: **This computer** (pick a folder) or **Ametone server**. Everything can be changed later in **Settings › Library**: the server's addresses (tried from the top; the first that answers is used), the Cloudflare Access service token, and the size of the offline copy (favorites, most played and recent tracks kept on the computer).

**Configuration files** (in `~/.config/ametone-desktop`; the Settings page writes them, and you can also edit them while the app is closed):

```jsonc
// desktop.json: a music folder on this computer, or null to use a Ametone server
{ "libraryDir": "/home/me/Music/Ametone" }

// cache/settings.json: backend settings
{
  "remote_urls": "http://nas.lan:8000,https://ametone.example.com",
  "remote_access_id": "<Cloudflare Access client ID>",
  "remote_access_secret": "<client secret>",
  "hot_cache_gb": 2,
  "preview_cache_gb": 2
}
```

**Environment variables** (set before starting the app; a backend setting set this way shows read-only in Settings):

| Variable | Effect |
|----------|--------|
| `REMOTE_URLS`, `REMOTE_ACCESS_ID`, `REMOTE_ACCESS_SECRET` | Library server addresses and Access token (see the table above) |
| `HOT_CACHE_GB`, `PREVIEW_CACHE_GB` | Offline copy size, preview cache size |
| `AMETONE_PYTHON` | Python for the backend (checkout only; the Nix package brings its own) |
| `AMETONE_NO_YTDLP_UPDATE` | `1` skips the yt-dlp update on start (by default the newest stable yt-dlp is installed into `~/.config/ametone-desktop/pylib` and used from the next start) |

Saving into a server's library needs the server to run this version too (it adds `POST /library/upload`). The design is in [docs/desktop-and-storage.md](docs/desktop-and-storage.md).

---


### Upgrading from Youtify

Ametone was called Youtify until 3.4.0. Nothing needs to be done by hand: on first start the library's `.youtify/` folder becomes `.ametone/` (one rename on the same disk, nothing copied or deleted, the old name left as a link), and so do `~/.cache/youtify` and the desktop app's `~/.config/youtify-desktop`. Old `YOUTIFY_*` settings still work. The image is now `sakhund/ametone`; `sakhund/youtify` gets the same image for this release, so switch the image name at your convenience.

## Quick start

1. Paste a YouTube URL and hit **Search** — thumbnail and metadata load while the audio caches in the background.
2. Press **play** to preview, then pick a preset or change any effect while it plays; the sound changes in place. Set a time range if you want a clip.
3. Edit metadata and cover art.
4. Hit **Download** — the file streams to your browser, or saves to the server in Server Save mode.
5. In Server Save mode, open **Library** to play saved tracks (with OS lock-screen / desktop controls), organize playlists, browse by album/artist/genre/year or any pinned custom key, filter and sort, batch-edit metadata, reprocess effects, or delete.
6. Open **Settings** for storage & cache (SSD hot tier, device cache) and library maintenance (scan for new files, rebuild index).

> **Tip:** serve Ametone over HTTPS (e.g. `tailscale serve`, or a reverse proxy with a certificate) to unlock the full mobile experience — lock-screen media controls, offline device caching, and homescreen install.

---

## Development

Backend: `pip install .`, then `python backend/main.py --save-dir ~/Music/Ametone`. It serves on `:8000`.

Frontend: `cd frontend && npm ci && npm run dev`, then open `http://localhost:5173`. Vite proxies API calls to the backend on `:8000`.

Production build: run `npm run build` in `frontend/`. The backend serves `frontend/dist` on `:8000`.

## Contributing

Issues and pull requests are welcome. Please open an issue before starting significant work so we can discuss the approach.

## License

See [LICENSE](LICENSE).
