# Ametone desktop and storage design

Status: agreed 2026-11-29, not built. Working copy: https://claude.ai/artifact/5wnoUN45gGEr3aQmnem5Go

The desktop app runs the same backend as the server, and its UI only ever talks to that local backend. A library has exactly one owner that writes to it; every other device reaches it through the owner's API, on the home network first and through Cloudflare when away.

## At a glance

```mermaid
flowchart LR
  subgraph Desktop["Your desktop (Electron)"]
    UI["Window with the UI<br/>talks only to its backend"] --> LB["Local backend<br/>renders previews, exports"]
  end
  subgraph NAS["NAS (Docker)"]
    S["Ametone server<br/>library owner, only writer"] --> F["Music folder<br/>.ametone sidecars, originals"]
  end
  LB -- "1. home address first" --> S
  LB -- "2. away: service token" --> CF["Cloudflare Access<br/>public URL"]
  B["Browser or phone<br/>Google sign-in"] --> CF
  CF --> S
```

Only the NAS server writes the library. The desktop renders locally and reaches the NAS on the home network first, through Cloudflare when away; browsers sign in with Google.

## Decisions

| Topic | Choice | Why |
| --- | --- | --- |
| Desktop shell | Electron | Ships one known Chromium. The audio preview engine is tested in Chromium and Firefox; Tauri uses WebKitGTK on Linux, which is untested. |
| UI and backend | The UI talks only to its own backend (local on desktop, the server in a browser) | One code path for the frontend; switching libraries is a backend concern. |
| Writers | One owner per library | Two backends writing sidecars and `metadata.db` over a network share corrupt each other; locks over SMB are unreliable. |
| Storage access | OS mounts or rclone, no built-in protocols | Samba, SSH, Google Drive are solved by the OS and rclone; the backend just sees a folder. |
| Reaching home | Home address first, public URL as fallback | Fast and free at home, still works away. |
| Sign-in | Cloudflare Access: Google SSO in browsers, a service token from the desktop backend | Browsers get a normal login; the desktop needs no browser flow and the token never reaches the UI. |
| Offline | The page's offline storage, as in a browser (Keep Offline, automatic copies, quality) | Built 2026-12-01; replaced the backend's audio copy. |
| Settings | `settings.py`: env var > settings file > default | Already built; remote-library settings are added to it. |

## Modes

One backend, three ways to run it. The mode is a setting, not a different build.

| Mode | Where it runs | Library | Who uses it |
| --- | --- | --- | --- |
| Standalone (today) | NAS, Docker | Owns a local folder | Browsers, phones, and desktops in remote mode |
| Remote library | Desktop app | Owned by another Ametone server; reached over its API | Laptop or desktop at home or away |
| Fully local | Desktop app | Owns a folder on this computer | Offline use, or no server at all |

In remote-library mode the desktop backend acts as a gateway. Library reads, playlists and stats go to the owner; streaming comes from the owner, or from the page's offline storage when the track is kept on this computer. Downloads, previews and effect rendering run locally, then the finished file is uploaded to the owner, at home and away alike (see Build order, step 2).

## Storage

Each library has exactly one backend that writes to it. For the NAS that is the Ametone container; a desktop never writes there over Samba.

- **What the owner holds:** the music folder with its `.ametone/` archive (sidecars, originals, facet covers), and its own cache folder with `metadata.db`. Sidecars stay the source of truth; nothing about them changes.
- **Where the folder lives:** anything the OS can mount. A local disk, an NFS or SMB mount, or an rclone mount (Google Drive, SFTP, S3). The backend sees a plain folder and needs no protocol code.
- **Cloud mounts:** rclone with `--vfs-cache-mode full` for the library. The cache folder (database, preview chunks, hot tier) must stay on a local disk, never on a cloud mount.
- **Reading from other devices:** browsers and desktops in remote mode go through the owner's API, so they never touch the files directly.
- **Not supported:** two backends owning the same folder at once. The owner records a lock file in the library with its host name; a second backend that finds a fresh lock refuses to write and offers remote mode instead.

## Network and sign-in

The desktop backend keeps a short list of addresses for the owner and uses the first one that answers.

1. Try the home address (for example `http://nas.lan:8000`) with a 1 s timeout on `GET /config`.
2. If it does not answer, use the public URL behind Cloudflare.
3. Probe again when the OS reports a network change, and every 60 s while on the public URL, so it moves back home on its own.
4. If neither answers, stay up in offline mode: play what the page stores offline and show the rest of the library as unavailable.

**Changed 2026-12-07 (owner):** Ametone has its own accounts now (auth.py), and Access in front stopped every client that is not a browser on that domain: the Android app, the web client on another host, guests. The public address lets Ametone through Access (Bypass) and Ametone's sign-in is the wall: limits on guessing per address and per account (`throttle.py`, the visitor's address from `CF-Connecting-IP` when the request comes through the tunnel), the first admin made from the home network only, and a Cloudflare rate-limiting rule on `/auth/*` in front (README, "Reaching the server from outside"). The desktop's Access token (below) still works for setups that keep Access. The original plan:

Sign-in, using Cloudflare Access in front of the public URL only:

- **Browsers:** an Access application with Google as the login.
- **Desktop app:** an Access service token. The desktop backend sends it as the `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers to every address in its list (a server without Access ignores them). It is stored in the desktop's settings, never sent to the UI.
- **Home network:** no Access in the path, as today.
- **Tunnel:** `cloudflared` on the NAS publishes port 8000. Twingate or Tailscale would also work, but browsers away from home would need their client installed.

## Desktop app

Electron is only a window around the existing app; all logic stays in the Python backend.

- **Start:** Electron picks a free port on `127.0.0.1`, starts the bundled backend with a cache folder under the user's app-data directory, waits for `GET /config`, then loads the UI from it. Closing the window stops the backend.
- **What is bundled:** the backend, `ffmpeg`, Rubber Band, Deno and `yt-dlp`.
- **Rendering stays local:** previews, effects and exports run on the desktop's CPU, so a slow NAS is never in the audio path. The finished file is uploaded to the owner.
- **Offline tracks:** the same offline engine as in a browser (Settings › Storage & Offline): kept items, then automatic copies within a budget. The desktop shell keeps the same port across starts, because the page's storage belongs to that address.
- **Security:** the backend listens on `127.0.0.1` only and requires a random per-launch token from the window, so other local programs cannot drive it.
- **Settings page:** gains a "Library" section: Local folder / Remote server, the address list, and the service token.
- **Platforms:** Linux only for now. One library at a time.

## Nix

Nix is for the desktop app only; the NAS server runs in Docker, as today. The flake has one output, `packages.ametone-desktop`: Electron around the backend and the built frontend, with ffmpeg, Rubber Band and Deno on its `PATH`.

`yt-dlp`: the app ships a known version and, on start, updates it to the latest stable release (never nightly) in its app-data folder. If that update fails, it keeps the shipped one. Updates are what keep downloads working when YouTube changes; a pinned `yt-dlp` stops working within weeks or months.

## Build order

Each step ships on its own and is useful before the next one exists.

1. **Remote-library mode in the backend.** *(Built: `remote.py`.)* A setting points a backend at another Ametone server; library, playlist, stats and streaming routes are passed through, with the address list and service token. Proof: a second backend on this machine browses and plays the NAS library, falls back to the public URL when the home address is blocked, and plays offline-copied tracks with the network cut.
2. **Save to the owner.** *(Built: `POST /library/upload`.)* A `POST /library/upload` on the owner takes a finished audio file plus its sidecar; the remote backend renders locally and uploads. This is the only way a desktop saves, at home (over the LAN) and away. Proof: a track saved on the desktop appears on the NAS with identical sidecar and audio, and a re-save updates it in place.
3. **Electron shell and the Nix flake.** *(Built: `desktop/`, `flake.nix`, Settings > Library.)* The window, the bundled backend, the Library section in Settings, then the `ametone-desktop` flake output. Proof: the app starts on Fedora from the flake, works fully local and in remote mode, and the click-track probe passes inside it.

## Answered questions

| Question | Answer |
| --- | --- |
| Where does the NAS server run? | Docker. No NixOS module. |
| `yt-dlp` under Nix | Ship a known version, update to the latest stable release on start, fall back to the shipped one. |
| Save straight to the NAS folder when at home? | No. One way to save: the desktop uploads the finished file to the server (home address at home, public URL away), and the server writes it to its own disk. Same bytes over the network as a Samba write, and the server stays the only writer. |
| Several libraries in one app? | No. One library at a time. |
| Platforms | Linux only for now. |
