<div align="center">

<img src="frontend/src/assets/logo.svg" width="128" height="128" alt="Ametone logo" />

# Ametone

*Your own music library, on your own server, in every browser you own*

[![Docker image](https://img.shields.io/docker/v/sakhund/ametone?sort=semver&style=flat-square&label=docker&color=38bdf8)](https://hub.docker.com/r/sakhund/ametone)
[![Docker pulls](https://img.shields.io/docker/pulls/sakhund/ametone?style=flat-square&color=38bdf8)](https://hub.docker.com/r/sakhund/ametone)
[![Build](https://img.shields.io/github/actions/workflow/status/sadigaxund/Ametone/docker-image.yml?style=flat-square&label=build)](https://github.com/sadigaxund/Ametone/actions/workflows/docker-image.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg?style=flat-square)](LICENSE)
<!-- ![Platform](https://img.shields.io/badge/platform-web%20%7C%20linux%20%7C%20android-lightgrey.svg?style=flat-square) -->

[Quick Start](#quick-start) • [Setups](#setups) • [What it does](#what-it-does) • [Guide](docs/guide/README.md)

</div>

Ametone keeps your music in plain files on your own disk and plays it everywhere. Bring in a track from a link or a file, shape its sound, tag it, and save it. Then play it from any phone, tablet or computer, online or off.

<p align="center">
  <img src="docs/screenshots/library-live.webp" alt="The Library with rain, ripples and mist moving behind it, a track playing in the panel" width="100%" />
  <br>
  <em>Browse by album, artist, genre or year. Rain, mist and optional background sound when the music stops.</em>
</p>

> [!TIP]
> Try it on a made-up library first: `python backend/main.py --demo` starts with 32 tracks and a year of listening.

## Quick Start

**A server** (Docker; a NAS or any Linux box): save [`docker-compose.yml`](docker-compose.yml), set its two folders and
your user id, then

```console
docker compose up -d
```

Open `http://<server>:8000` on your home network and create the admin account with the setup code from
`docker logs ametone`. The whole walk-through: [Server](docs/guide/server.md).

**The Android app**: on its own, or with your server. [Android App](docs/guide/android.md).

<!-- Template until the app is on Google Play: the link opens its store page once it is published. -->
<a href="https://play.google.com/store/apps/details?id=io.github.sadigaxund.ametone"><img alt="Get it on Google Play" src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png" height="64"></a>

**The desktop app** (Linux): the AppImage or Flatpak attached to each [release](https://github.com/sadigaxund/Ametone/releases),
or `nix run github:sadigaxund/Ametone`. [Desktop App](docs/guide/desktop.md).

## Setups

| You want | Page |
|---|---|
| One library for every browser, phone and computer | [Server](docs/guide/server.md) |
| Effects and plugins for imports, but no library on the server | [Processing-Only Server](docs/guide/processing-server.md) |
| A server for the apps only | [API Only](docs/guide/api-only.md) |
| A library in a folder on one computer | [Desktop App](docs/guide/desktop.md) |
| Your server's library on the computer, also offline | [Desktop App With a Server](docs/guide/desktop-with-server.md) |
| The music on your phone, no server | [Android App](docs/guide/android.md) |
| Your server's library on the phone | [Android App With a Server](docs/guide/android-with-server.md) |
| The phone's library, with a server for imports | [Android App With a Processing Server](docs/guide/android-with-processing-server.md) |
| The web app on another host | [Web Client](docs/guide/web-client.md) |

Then: [reaching it from outside](docs/guide/cloudflare.md), [setting it up from files](docs/guide/setup-from-files.md),
[every setting](docs/guide/configuration.md), [backup](docs/guide/backup-and-restore.md) and
[plugins](docs/guide/plugins.md). The guide is also the project's wiki.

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

- Bring in audio files and folders, or a track from a link or a search through a source plugin (the Internet Archive's openly licensed music comes with it).
- Cut it to a time range, and save as MP3 320, FLAC or WAV in one encode.
- Tag title, artist, album, genre, year, cover art and any field you invent.

**Shape**

- Five effect groups: Tone, Enhance, Space, Speed and Output, each with its own on/off switch.
- Looks apply a whole sound in one click: Slowed + Reverb, Nightcore, 8D Audio, Concert and more. Save your own.
- The preview changes in place while it plays, with no gap. The saved file sounds exactly like the preview.

**Play**

- Browse by album, artist, genre, year or any tag you pin.
- Manual playlists, and dynamic ones built from rules like "played 10+ times" or "not heard in 3 months".
- Shuffle, repeat, a queue, crossfade and a sleep timer. Media keys and lock-screen controls on Linux and Android.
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
