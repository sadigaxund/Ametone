# Next round: products, plugins, sharing, data (2026-12-03)

Status: **agreed and locked** (2026-12-03). Mocks: https://claude.ai/artifact/ASpcYUCrErKr4enzeW1URo (sections 1-9 below refer to them).

## Products from one codebase

| Product | What it is | Repo |
|---|---|---|
| **Ametone Server** (Docker, TrueNAS) | The library, its storage, users, plugins. Serves the web app too; `SERVE_UI=0` turns that off. | this repo, Apache-2.0 |
| **Ametone Desktop** (Electron) | Two modes, chosen at first start and switchable in Settings: **This Computer** (runs its own server inside) or **Connect to a Server** (pure client, no server inside). | this repo |
| **Ametone Android** (Capacitor) | Pure client. Consumes the built web app from this repo as a package; adds native media service, share target, offline storage. Paid (about $5 a year), closed. | separate **private** repo |

- Apache-2.0 allows a closed, paid app built on this code; keep the licence and NOTICE in the app. Outside contributions to this repo stay usable under Apache too.
- **Clients talk to the server directly.** Desktop in Connect mode stops running a hidden local server that forwards (today's `remote.py`); the offline library answers move into the client (needed for Android anyway). `remote.py` is retired once clients cover it.
- **Settings are split by owner:** "This Device" sections (Display, Ambience, Storage & Offline) everywhere; "Server" sections (Server Storage, Maintenance, Keep Originals, Plugins, Users) to whoever is **signed in as an admin**, from any client, phone included. Until sign-in exists, today's rule stays.

## Plugins (Download leaves the core)

- The core is a music library and player. The **Download** tab becomes **Import**: drop files, metadata, effects. Mock 8.
- Import always shows the file drop zone; a source plugin adds a link/search box above it, with one chip per source only when there are two or more.
- A **source plugin** is a Python package installed on the server, found through an entry point (`ametone.sources`). It implements a small interface in the core: `search(query)`, `resolve(url)`, `fetch(item) -> audio file + metadata`. The core keeps all the UI (search box, results, metadata and effects cards, preview), so plugins ship no UI code and clients need none.
- Packaging: each plugin repo has a `pyproject.toml` declaring `[project.entry-points."ametone.sources"] example = "ametone_example:Source"` and its own `dependencies`; `pip install <name or git URL>` is the whole install; the core lists them with `importlib.metadata.entry_points(group="ametone.sources")` and checks the plugin API version each declares.
- Spotify: yt-dlp cannot download Spotify (DRM). spotdl reads track/album/playlist metadata and covers from Spotify, then finds the audio elsewhere. So `ametone-spotdl` is a metadata and listing source on top of another source that can search; a Spotify link goes to it.
- One repo per source (for example `ametone-spotdl`, which matches its audio through another installed source). Each registers a source id and its URL patterns; a second plugin claiming the same id is refused; when two claim a URL, the user picks the source chip. Plugin routes live under `/plugins/<id>/`, on the same server address, so clients never visit a plugin's own URL.
- Install: Settings › Plugins (admins only; mock 9): list, version, enable switch, Update, Remove, Add by package name or Git address with a warning (plugins run with full server access), "Update Plugins on Start" like yt-dlp. Docker also takes `AMETONE_PLUGINS="<name or Git address> ..."` installed at start.
- Dev: clone the plugin beside this repo, `pip install -e ../<plugin>` into the dev venv; the core finds it.
- A server with a source plugin and no library folder = today's Browser Download mode.
- ~~**The Play Store app never shows plugin sources** (build flag): Import there is files only.~~ Changed 2026-12-08 (owner): the Android app shows the plugin sources of the server it is connected to, like the web app (one build; the app may be paid). It stays a neutral tool, like Kodi: it ships no plugins, and the app, its store listing and screenshots, the docs and the wiki name only openly licensed plugins (Internet Archive). Private plugins are never named, linked or listed anywhere, "community" sections included; nobody claims they are someone else's.

## Users, auth, sharing

- Accounts per server: passwords + sessions, long-lived tokens for apps, invite links later. Roles: admin, member.
  *Superseded (2026-12-07, owner): roles are Admin / Editor / Listener (docs/plan.md section 20); existing members become Editors.*
- Each user's library holds the tracks they saved; the audio is stored once even if two users save the same track. A built-in **Shared** collection: anything put there is visible and playable to every user, who can add it to their own library without a copy.
- One server process is the design (household scale). Multiple processes or a load balancer would split in-memory state (download progress, shared playback, stats totals, workers) and SQLite writes; not planned. Scale = one server per household.

### Share links

- Buttons (mock 3): playlist header ⋮ becomes a pencil (its menu is editing only); row = Shuffle · Download · Share · Edit; Favorites = Shuffle · Download · Share; track ⋮ gains "Share…".
- Dialog (mock 4): works for Once (one visit) / 15 min / 1 hour / 24 hours / 7 days / Forever; when it ends a listener mid-song hears the song out. Optional custom ending, else random. "Let Listeners Save Files" off by default (sharing files is the legally risky part). "Show Hearts" on.
- Everything a guest loads lives under `/share/<token>/…` (page, API, audio, covers, app files) so one Cloudflare exception `/share/*` covers it and nothing else is exposed. The token scopes the API to that share's tracks only.
- Guest view (mock 6) is the **existing playlist view in a guest mode**, not a new view: same header, track list and player components, fed by the share API; hidden: tabs, sidebar, edit buttons, editing menu items; hearts go to the link.
- Guest view details (mock 6): logo header, no tabs; playlist read-only; track menu = Play Next, Add to Queue (+ Save File if allowed); player, fog, rain; no ambience (owner, 2026-12-04). Guest hearts count on the link, never the owner's Favorites. A single-track share opens the full-screen player.
- Links are **live**: the share points at the playlist, so a dynamic or edited playlist shows its current tracks. **No server-side snapshot or cache**; guests get ordinary browser caching of covers and audio, nothing offline.
  *Superseded (2026-12-03, owner): each share is its own list, filled from its source when made, then edited on its own (docs/plan.md section 5). Links no longer follow the playlist.*
- Where links are managed (mock 5): **both**. A "Shared Links" section in the Library sidebar like playlists, numbers on top (ends in, opens, distinct listeners, minutes listened, hearts, plays per track) with Copy, Extend, End Now; and a full "Shared Links" table in the Stats tab (room for more sharing numbers later).
  *Superseded (2026-12-03, owner): Shared lists are a sidebar group of their own, and there is no global Shared collection; music files are shared, the lists belong to accounts.*
- Desktop full-screen player (mock 7, **locked** 2026-12-03): tapping the player opens a full-window Now Playing, replacing the slide-out panel; the player uses the full width; **Up Next is hidden** until the queue button (bottom right, next to Devices) is pressed, then slides in over the right side; the same button, ✕ or a click outside closes it. Esc or the ⌄ arrow goes back; the fog stays visible behind.

## Covers and caching

- Embedded covers today: capped at 1000 px on the longest side, JPEG quality 88, no crop (a 1280x720 thumbnail becomes 1000x563, roughly 80-200 KB). Not 2K. Proposal: cap embeds at 800 px (still sharp on a lock screen) and keep them in the files (file managers, other players, offline copies carry them).
- The server makes **sized copies** for the app (about 96 px lists, 300 px grids, full for the player), cached on the SSD and versioned by `updated_at`; lists download 20-50x less. Same for playlist and Browse covers. The file is never rewritten for this.
- Ambience sounds cached for good by the service worker (load once, work offline); the fog's loudness data cached by the client; library list and stats fetched as changes since last time.

## Smaller items

- Header tab growing from icon to label animates (mock 1, v2): each tab animates its real measured width over 0.3 s on one curve (v1 animated max-width, which stalled and looked jerky). **Locked 2026-12-03: C Glide** (the underline glides to the new tab while it widens and its label fades in).
- Download-finished sound (mock 2, v2): quiet (peaks -18 dB), trimmed only before the drop, tail kept. **Locked 2026-12-03: Tap** ("Water_drop_9", Freesound 166325, CC0, tail kept, peaks -18 dB); the setting is Off / Tap. It is ambience, not music: it plays at full level (the Background Sound volume does not affect it), and only while no music or preview plays (it never sounds over a track, never touches the player or the system media controls). v1 sounded lo-fi (previews over-processed, tails cut). Row in Settings › Ambience.
- Stats: "Most skipped" replaced by **Ambience Listened** (Background Sound time per range; the client reports it like listens).
- Share target (built, ac84f18): the installed web app (Chrome install) registers in Android's share sheet; a shared link opens the Download tab and resolves on your server. It matters until the native app exists, and for anyone using the web install. After the plugin split: a shared link resolves only when the server has a source plugin (else a short message), and shared audio files go to Import. The Play Store app handles shares natively: files only, never links.
- Library start view setting: All, Favorites, Browse or a chosen playlist, per device.
- Keep Originals (server setting, on by default; off = effects editing re-fetches from `source_url`; uploads and imports always keep theirs) + Maintenance "Remove Originals" for tracks whose source is still online.
- Browse: group titles left-aligned in both layouts; the group selector's scrollbar hides like the rows'.
- Android stage: background headphone controls (native media service).

## Ideas agreed for later (2026-12-03, not scheduled)

- **Open with Ametone / default audio app.** Android native: an `ACTION_VIEW audio/*` intent filter (Android offers "Always"). Desktop app: file associations (Linux `.desktop` MimeType, Windows/Mac via the packager), double-click plays. Chrome-installed web app: manifest `file_handlers`, desktop Chromium only (Android web installs get only "Share to"). The file plays at once as a one-off queue item, never imported or uploaded silently; the player offers **Add to Library**.
- **Folders as playlists.** A "Folders" section in the Library sidebar; each folder is a live playlist of its audio files (re-scanned on open, watched on desktop). The file's own tags are the truth; Ametone writes nothing into the folder. Ametone's extras (favourites, plays, playlist membership, fixes) live on the device, keyed by a fingerprint (size, duration, hash of the start) so renames and moves keep them. Edits stay in the app unless **Save Tags to File**. New files land in an Unresolved-like "Uncategorised" view. **Add to Library** uploads one to the server (deduplicated by fingerprint afterwards). Plays can report to Stats as device tracks. Platforms: desktop app (fs + watcher), Android native (folder picker with persisted permission), Chrome web install on desktop only (File System Access, permission each session); not Android web. In the desktop app's This Computer mode a folder can simply be part of the library.
- When: after the native Android base; the desktop app can have both earlier.

## Decisions for the run (2026-12-03)

- Release 3.6.0 (everything since 3.5.0) before the plugin split.
- Docker: **core-only image**; source plugins come in through `AMETONE_PLUGINS` (README and the compose file say so).
- Sign-in: off until the first admin is created in Settings; from then on required.
- Android: private repo `sadigaxund/ametone-android`, app id `io.github.sadigaxund.ametone`; tested on Waydroid (adb at the Waydroid IP, port 5555).
- Run order: 3.6.0, step 4 (plugin split), step 6 (accounts, direct clients), step 8 (Android base); steps 5 and 7 after. Push to feat/react-port and the new repos as work lands; no merge to main or release after 3.6.0 without the user; findings collected into one report at the end, stopping only for blockers.

## Order

1. Quick fixes: Browse title alignment (done 9bc7bc0: centred in the row too), group selector scrollbar (not reproduced in Firefox; waiting for a screenshot).
2. Small features, **done 2026-12-03**: Ambience Listened (44d9845), share target (ac84f18), Library Opens On (21e81e2), sized covers (de10c1f), Background Sound files kept by the service worker (5026d6e). Still open from the caching list: library list and stats fetched as changes only.
3. Picks from the mocks, **done 2026-12-03**: Glide header tabs (ca8b36a), Download Finished Sound Tap in Settings › Ambience (2d26e52), full-window desktop player (6ddf7cc).
4. Plugin split (Import in core, sources in their own repos), so everything after builds on the clean core. **Done 2026-12-03.** As built: plugins do not depend on the `ametone` package (it is not on PyPI; the core checks `Source.api` instead); every install, update or removal builds `plugins/next` and swaps it in at the next start (a first plugin loads at once), with Restart Now re-running the server in place; updates at start apply at the following start without asking; until sign-in, adding, updating and removing are allowed from the server's own machine or with `AMETONE_ALLOW_PLUGIN_INSTALL=1`. A Git address in `AMETONE_PLUGINS` resolves to the repo's main-branch zip (no Git needed in the image).
5. Share links (work with one user). **Done 2026-12-03** except the Library sidebar list (mock 5 A; waits on the uncommitted edit in SourcesSidebar.tsx): dialog (mock 4), header Share + pencil and track "Share…" (mock 3), guest page (mock 6, a guest shell over the same player; rows are MediaRows, not the library TrackList), Stats › Shared Links table (mock 5 B), hearts on the link, "once" links tied to the first browser, 15 min audio grace after the end.
6. Accounts and sign-in, Shared collection, admin settings from any client, clients talking directly (retire `remote.py`). **Partly done 2026-12-03:** accounts (admin, member), sign-in off until the first admin, sessions (browser cookie 90 days sliding, app token a year, media key for media URLs), admin-only server changes, Settings › Account and Users, the client's server address and token (`api/server.ts`, for the Android app). **Still to do:** per-user libraries and the Shared collection; the desktop app talking to a server directly (step 7; until then its Connect mode cannot reach a server with sign-in on).
7. Desktop modes cleanup; `SERVE_UI`. **Partly done 2026-12-03:** `SERVE_UI=0`; the desktop app in Connect mode signs in to a server with sign-in on (through `remote.py`). **Open (needs a decision):** retiring `remote.py` for a direct client: offline copies belong to the page's address, so a desktop that switches between a LAN and an internet address would keep two sets; options are one fixed address per server, or the bundled app page (like Android) with its own offline store.
8. Android repo (private). **Base done 2026-12-03:** `sadigaxund/ametone-android` (private; Capacitor 8 because 9 needs Node 24), app id `io.github.sadigaxund.ametone`; the web app's app build (`VITE_APP=1`: server address on the sign-in page, token + media key, no service worker, Import files only, no Plugins/offline sections); native AmetonePlayback plugin (foreground MediaSession service: background playback, lock screen, shade, headphone buttons). Tested on Waydroid (Android 13): connect, sign in, covers, play, background, pause/next/play from the system. Next for it: offline copies on the device, share sheet (audio files to Import), licences screen, icon/splash, store signing.
