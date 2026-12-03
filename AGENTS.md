# Ametone — Code map for AI agents

## Architecture

FastAPI app serving the React single-page frontend built into `frontend/dist`. Two modes: **Browser Download** (streams to browser) and **Server Save** (writes to disk with SQLite index). The Download tab is called **Import** (`#/import`, `#/download` still works); links and search there come from source plugins.

## Frontend (`frontend/`)

Stack: Vite, React 19, TypeScript (strict), Tailwind v4, `my-you-eye` components, react-query for server state, zustand for client state.
Routing is a small local hash router (`#/download`, `#/library`, `#/settings`).

| Folder (`frontend/src/`) | Role |
|---|---|
| `api/` | Typed fetch client, one module per backend area |
| `app/` | Shell, router, query client, toasts, confirm dialog, service-worker registration |
| `stores/` | zustand stores (player, download form, A/B snapshots) |
| `features/download`, `metadata`, `player`, `library`, `settings` | View code, one folder per feature |
| `components/local/` | Generic stand-ins for components my-you-eye lacks |
| `styles/` | `theme.css` token overrides and `app.css` layout helpers |

**Library rules (agents must follow):**
- Read `node_modules/my-you-eye/components.json` and `references/rules/*.md` before writing component code.
- Use only the props and variants listed in `components.json`.
- `className` on a library component is for layout only (width, margin, grid placement).
- Style through tokens only; no hardcoded colors, radii, or durations.
- Never copy library source into this repo.
- Keep source files at 250 lines or fewer; split inside the same folder.
- Never use `dangerouslySetInnerHTML` with user metadata.
- A stand-in in `components/local/` is generic, prop-driven, and has no Ametone words in its API.
- Each stand-in starts with `Local stand-in until my-you-eye ships <Name>.` and `Upstream: sadigaxund/my-you-eye#<n>`.
- A CSS workaround for a library gap names its upstream issue in a one-line comment.
- When the library lacks something, write it down in `.dev/port/my-you-eye-notes.md` (what, where, why a generic version would help other apps) instead of forcing it into the app or posting an issue. The user decides what gets filed; the aim is clean app code and a library that suits many apps, not Ametone-shaped APIs.

**Layout rules (locked):**
- Download view: the Audio effects card and the Metadata card share one row and are always equal height.
- The Audio effects card is layout A (approved 2026-11-29; its Original switch moved to the preview card as Before / After on 2026-12-03): Looks chips and the active-effect pills (each with ×) on top, then tabs Tone · Enhance · Space · Speed · Output, one group open at a time, each group with an on/off switch that keeps its settings; a dot on a tab marks a group that changes the sound. No Mixes list, no "Fast preview".
- Effects rows (revised 2026-11-30, mocks V1/R/E1/P1/L1): every row is label | control | slot (2.5rem). No value column: a slider's value floats over the knob while it is moved, hovered or focused. A slider's reset shows only when it differs from its target (the EQ profile's value in Tone, the Quick Speed pick for Speed, else the default) and sits centred in the slot, so its gaps to the track and to the edge are equal; choosers and segmented rows end on the same edge. On a narrow card (content under 28rem, a container query: phones, tablets with the cards side by side) each label sits on its own line above its control. The active-effects row is built like the Looks row (32px square, 32px chips scrolling sideways with a fade, 32px square): a sliders square (pink-tinted with a count while effects are on), pink-tinted chips each with ×, and Reset all. Looks chips stay neutral. Labels are short (Reverb Mix, Repeats, Width, Presets, Trim) in an 8.5rem column with an (i) each. Five equal-width tabs (they scroll only when the card is too narrow, i.e. on phones).
- Tone: an EQ profile sets the five band sliders (plus Sub-bass, Air); nothing stacks on top. A dot after the profile's name marks changed sliders; the save button in the EQ row's slot stores them as your profile (yours above the built-ins, deletable; built-ins fixed). Looks: "+" saves every tab's settings as your Look; yours come first; Manage reorders (whole-row drag), renames/deletes yours, hides built-ins (never deleted). Stored server-side via `/fx-presets`.
- The current build plan with every agreed item is `docs/plan.md` (2026-12-04): build in its order and tick it.
- The next round (products and modes, Download as source plugins, share links, users, covers and caching, Android in a private repo) is agreed in `docs/next-round-design.md` (2026-12-03); build in its order.
- Offline storage, the Settings rework, the shared list header, merged Browse, player shuffle/repeat, the Stats tab, header tabs and the Library start view are designed and locked (2026-12-01) in `docs/offline-and-settings-design.md`; build from it, in its order.
- Fog, rain, ripples and Background Sound are designed and locked (2026-12-02) in `docs/background-design.md`; build from it.
- Preview card is layout A (approved 2026-12-03, revised 2026-12-04, mock https://claude.ai/artifact/XCWx68YJe82VuoUPtDKLoG sections 3-5): loudness bars over the whole track with two trim handles (the visible handle lines meet the card's content edges, like the play button and Before / After); then one row: a calm round play button, position / total, "Trim 0:00–2:07" (T2: fields typed in place, `TimeField.tsx`, only an underline shows hover / typing / invalid), and a Before / After switch (Before = the Original switch: plays the source, settings kept). Bars in one colour: heard brighter, not yet heard quiet, trimmed the border colour; no colour per mix and no marks for unrendered parts. After is measured in the browser from each decoded segment heard (`preview/bars.ts`), the source where not measured yet. Code: `preview/WaveBars.tsx`, `drawBars.ts`, `TimeField.tsx`.
- Metadata card is M1 (2026-12-03): the cover beside Title and Subtitle; then Artist + Album; then Genre + Year (2:1). Subtitle is a real tag (ID3 `TIT3`, Vorbis `SUBTITLE`), part of the file name ("Title - Subtitle (Album) - Artist"), filterable and searchable, never a Browse group; list rows show "Title · Subtitle" (`rowTitle`; smaller and muted once my-you-eye's MediaRow can, see `.dev/port/my-you-eye-notes.md`).
- Library sidebar (2026-12-03): built-ins, then groups each under a small heading: Playlists (New Playlist is the + on that heading), Pinned (Browse groups pinned with the pin in their header bar or a tile's right-click / long-press menu; unpinned from the row's ⋮; the same 32 px thumb box, round for artists; stored server-side, `pins.py`, `GET/PUT /pins`), Shared Links.
- Share dialog is S1 (2026-12-03): full-width durations, the ending typed into the link preview (`Public Address/share/…`), two switches with (i) hints, no help text in view.
- The library editor's Effects tab is Import's effects card holding the track's saved effects (`edit/fxSwap.ts` sets Import's settings aside while it is open and holds Import's preview); Rebuild sends the card's Fx to `POST /library/{id}/reprocess` (`fx`), rendered with the same chain as `/save`, in the file's own format.
- Play buttons are calm everywhere (decided 2026-12-03): `variant="secondary"`, round where they were round, filled icon. Blue is for state (seek fill, active modes), not for Play.
- The taller card sets the row height. When the effects card is taller, the Metadata card fills the gap with extra empty custom-tag rows (never a blank area); custom tags never scroll.
- The Metadata card keeps its current my-you-eye look; mockups that show an older look are not a reason to change it.
- Implemented in `features/download/DownloadView.tsx` (grid `items-stretch`). Guard: start the backend, `npm run build`, then `node frontend/tests/layout-equal-height.mjs [baseUrl]` (default `http://localhost:8765`; needs ffmpeg and Playwright, `PLAYWRIGHT=<path to index.mjs>` overrides the import).

**Preview playback rules (locked):**
The preview must sound like one continuous playback: no gap, no time slip, no audible swap. Effects change as if applied live. These rules are how; do not trade any of them for a shortcut.
- **One clock.** The preview plays decoded audio scheduled on a single Web Audio `AudioContext`. Never two `<audio>` elements handing over to each other, never steering one clock to match another. (The two-element engine in `features/download/preview/` predates this rule and is being replaced.)
- **One position.** The playhead is one number in song (source) time, derived from `AudioContext.currentTime` and an anchor. Every mix maps song time to its own time (trim offset; tempo for speed effects). Nothing else holds a position.
- **Segments.** The server serves every mix as fixed 2 s segments with an exact sample count (lossless, no MP3 encoder delay or padding). The same endpoint serves a render in progress and a finished one, so a render finishing is not an event for the player: the next segment simply exists.
- **Switching effects.** The new mix starts at the identical sample as the old one. Each mix plays through its own `GainNode`; a switch is a linear crossfade (gains sum to 1) scheduled in `AudioContext` time with `linearRampToValueAtTime`. Never `setInterval` volume steps, never blend audio that is not sample-aligned (that causes echo and cancellation).
- **Switching to an unrendered mix.** The old mix keeps playing. A render starts just ahead of the playhead with at least 5 s of pre-roll that is rendered and discarded, so stateful filters and `loudnorm` sound the same as in the full render. The blend happens at the first available segment. Never silence while waiting.
- **Mid-song renders** keep feeding segments to the end of the range; no handover to the full render during continuous playback (the full render serves seeks).
- **Repeated switches** fade every other mix from its current gain (`cancelAndHoldAtTime`); blends never stack.
- **Seek** is the only intended jump: 5 ms fade out and in, no click.
- **Speed effects** (speed with pitch, tempo with key kept) are a mapping, not an exception: position advances at speed × tempo; a switch between speeds re-anchors at the switch sample.
- **Render lazily, in chunks.** The server renders a mix only around where the listener is (about 30 s ahead, each chunk with pre-roll), never the whole track per change. Track length must not matter, so there is no preview length limit; a size cap on the preview cache keeps disk use bounded.
- **Loudness without state.** Chunks must sound the same however they were cut, so loudness is a measured, fixed gain (the source's integrated loudness, measured once) followed by a true-peak limiter, in preview and export alike. Not single-pass `loudnorm`, whose gain drifts with history.
- **Turning things off is one click:** Before / After in the preview card (the Original switch), an × on each active-effect pill, and an on/off switch per group. Each is just another switch (it blends like any change).
- **The seek bar shows what was heard:** each effect change colours the played part differently (built in the preview bars, 2026-12-03).
- **Proof before merge.** Run the click-track probe in Chromium and Firefox with audio routed to a null sink (never audible): no dropout, 0 ms slip when a render finishes, at most 2 ms at a switch.
- Reference demo with the agreed behaviour (one clock, 2 s segments, Ametone's EQ presets): https://claude.ai/artifact/5RozZThHtsWpu5B9hHru1R

**Dev workflow:**
- Run the backend with `python backend/main.py --save-dir <dir>`, then `npm run dev` in `frontend/`.
- `python backend/main.py --demo` runs on a made-up library with a year of listening (`demo.py`; in `<cache dir>/demo/`, the real library untouched; audio made once, sidecars, playlists and stats rewritten on every start so history ends today and all 9 stories apply; `--demo-reset` starts over).
- Vite serves on `:5173` and proxies every backend route to `:8000`.
- `npm run validate` (typecheck, lint, build) must pass before a commit.

**Serving:**
- `npm run build` writes `frontend/dist/`, and FastAPI serves it as the only UI.
- `GET /` answers 503 with a build hint when `frontend/dist/index.html` is missing. `SERVE_UI=0` (config.py) turns the web app off (`/`, `/assets`, root files, `sw.js`) for an API-only server; share pages keep their own file routes.
- `/assets/*` is mounted from `dist/assets`, and root files (manifest, icons) come from `frontend/public`.
- The service worker lives at `frontend/public/sw.js` and is served at `/sw.js` for root scope.
- Offline audio: `features/offline/` plans what this browser keeps (kept items, then automatic copies, within a device budget), downloads it in resumable 1 MB chunks from a dedicated worker into OPFS (`tracks/`), and holds downloads while a track loads. `sw.js` serves complete stored copies (names must match `features/offline/names.ts`) and starts no downloads; it only writes the files of a Background Fetch batch (`features/offline/background.ts`: Chromium phones, 200 MB+ of new downloads, finished by the browser with the page closed; a batch with no progress for 60 s goes back to the worker; `localStorage["ametone.offline.bgfetch"]="force"` for tests). The desktop app uses the same engine (its shell keeps the port in `desktop.json`, because page storage belongs to the address). Guard for the desktop case: `<scratch>/p24/desk-offline.mjs` under `xvfb-run` with an owner on :8785.

## Backend (`backend/ametone/`)

A Python package; module names below are files in it. `app.py` is the FastAPI app (`ametone.app:app`), `__main__.py` the command line (`python backend/main.py`, `python -m ametone` from `backend/`, or `ametone` after `pip install .`). Checks live in `backend/tests/`. The built UI is found at `<repo>/frontend/dist` (`AMETONE_UI_DIR` overrides; the Docker image sets it).

Layout: `config.py` (folders, mode, index DB, read at import) · `store.py` (track identity, sidecars, playlists, facet covers, saving/editing, DB healing, discovery) · `hotcache.py` (SSD hot tier, cache plan, work-cache cleanup) · `jobs.py` (download sessions and progress) · `routes/` one router per area (`ui`, `download`, `library`, `preview`, `shared` = shared playback, `stats`, `system` = storage/settings/remote/fx-presets, `playlists`, `facets`), included by `app.py` (lifespan, middleware). Domain modules as listed below. Inside `routes/`, package modules are `..name`.


- `GET /` serves `frontend/dist/index.html`
- `GET /preview/info` (mix length, rate, `eff`, capabilities incl. headphone 3D), `POST /preview/focus` (the mix being heard: drops queued prefetch of other mixes), `GET /preview/segment` (2 s lossless FLAC/WAV of a mix, fades applied at serve time). The `fx` query param is the JSON of `fx_chain.Fx`; `/preview-cache/clear` calls `preview_chunks.clear`. A new search or upload drops other videos' chunks.
- `preview_chunks.py`: lazy 10 s chunks of a mix, rendered with 5 s pre-roll from a decoded lossless source, 2 workers (audible beats prefetch), prefetch of the next chunk, LRU chunk cache capped by `PREVIEW_CACHE_GB` (default 2). Rubber Band joins are aligned by cross-correlation.
- `writeback.py`: batched library writes, so small edits do not wake the music disk. Every JSON file next to the library (sidecars, playlists, facet index, stats, shares, auth, fx presets) goes through `writeback.write_json` / `read_text` / `remove`; writes wait in memory plus a journal on the cache SSD (`<cache>/writeback/journal.json`, replayed at start) and reach the HDD together when `library_write_batch` (50) are waiting, after `library_write_delay` minutes (15; 0 = at once), 5 s after the HDD served audio (`disk_awake`), at shutdown/restart, or before anything reads the folder itself (`flush()`: rebuild, discovery, cleanup). A metadata edit without a new cover leaves the audio file alone (`file_pending` in the sidecar) and queues `store.sync_pending_file` (rename + re-tag) for the same batch. The sidecar's `audio_at` keeps the audio version across metadata-only edits; Compact copies and envelopes are named by `compact.version(item)` (`audio_at` or `updated_at`), so an edit does not re-encode from the HDD. New code that writes a file under the library must use writeback.
- `settings.py`: runtime settings (cache sizes, remote library), env var > `<cache root>/settings.json` > default, read on every use; `GET/PATCH /settings` (env-set ones are refused and shown read-only). Kinds: number, text, secret (never sent back, only whether it is set). Add new settings to its `SPECS`.
- `sources.py` / `plugins.py`: source plugins (docs/next-round-design.md, "Plugins"). The core fetches nothing from the internet; links and search go through plugins registered under the entry point group `ametone.sources` (interface in `sources.py`'s docstring, plugin API 1). `plugins.py` installs them with pip into `<cache root>/plugins/site` (on sys.path, after the core's packages), builds every change in `plugins/next` and swaps it in at the next start (a first plugin loads at once); `AMETONE_PLUGINS` lists ones to have; `routes/plugins.py` is Settings › Plugins (`GET/PATCH /plugins`, `POST /plugins/add|remove|update|restart`; installs only from loopback or with `AMETONE_ALLOW_PLUGIN_INSTALL=1` until sign-in). The YouTube source is the separate repo `sadigaxund/ametone-ytdlp`; for dev, `pip install -e ../ametone-ytdlp` into the dev environment. Item ids from sources are track identity (`youtube_id` in sidecars, kept for compatibility).
- `auth.py` / `routes/auth.py`: accounts and sign-in, off until the first admin exists (`POST /auth/setup`). Then the `auth_gate` middleware in `app.py` needs a session for everything but the page, its files, `/config` (cut down when signed out) and `/auth/*`: cookie `ametone_session` (browsers), `Authorization: Bearer` (apps), or `?key=<media key>` on media GETs only (audio, covers, `/playback/events`). Admin-only writes: `/settings`, `/plugins`, `/remote`, discover, rebuild. Stored in `.ametone/auth.json` (mode 600; cache root without a library). Skipped on the desktop app's local server (launch token). Client: `api/server.ts` (base address, token, media key for a bundled app page; same-origin pages use none), `app/SignIn.tsx`, Settings › Account and Users.
- `shares.py` / `routes/share.py`: share links (docs/next-round-design.md "Share links"). Owner: `GET/POST /shares`, `PATCH|DELETE /shares/{token}`. Guests: everything under `/share/<token>/` (open in the sign-in gate): the page (index.html with `/assets/` moved under the share; CSS font URLs too), `api/info|audio|cover|envelope|playlist-cover|listen|heart|file`, `ambient/`. Live: tracks are computed on each request; rule-based playlists are evaluated in Python (`shares._match` mirrors `features/library/rules.ts`; change both together). Stored in `.ametone/shares.json` with per-link numbers. Client: `app/guest.ts` (guest mode from the path), `features/guest/`, `features/share/` (dialog; Library sidebar "Shared Links" + `#/library/shared/<token>` detail, mock 5 A; Stats › Shared Links table, mock 5 B).
- `remote.py`: remote-library mode (`docs/desktop-and-storage.md`). A backend without a save dir and with `remote_urls` set passes `/library`, `/playlists`, `/facets`, `/suggestions`, `/save/peek`, `/fx-presets`, `/stats`, `/cache-plan` to the owner (middleware `remote_library` in `main.py`, runs first). First answering address wins (first 1 s, others 4 s); re-probed every 60 s while not on the first and on connect errors; `POST /remote/probe` forces it. When the owner has sign-in on, `POST /remote/signin` signs this backend in as an app (token in `<cache>/remote/session.json`, mode 600, sent as Bearer with every forwarded request; `POST /remote/signout`); `/config` carries the owner's `owner_auth` and Settings › Library shows the sign-in row (`ServerSignIn.tsx`). Addresses each carry their own Cloudflare Access token (`<cache>/remote/servers.json`, mode 600; the old global `remote_access_*` setting is copied onto every address once; `REMOTE_ACCESS_*` env still applies to all): `GET/PUT /remote/servers`, `POST /remote/check` (Check Now), `POST /remote/test` (one address with a typed token); every address is tested each minute. Offline: stored JSON/cover answers (`X-Ametone-Offline: 1`), writes 503. It keeps no audio: offline tracks are the page's (`features/offline/`); the old `<cache>/remote/offline` copy is deleted once at start. `/config` has `library.mode` (`local` / `remote` / `none`) and, in remote mode, the owner's `compact`. `POST /save` renders locally into a temp dir, then uploads to the owner's `POST /library/upload` (finished file + save details; the original only when `GET /library/originals/{video_id}` says the owner lacks it); progress status `uploading`. Guard: with an owner running (2+ tracks), `python backend/tests/remote_check.py <owner url>` (project venv, ffmpeg; starts its own relays and remote backend; covers browse, play, save, re-save, fallback, plan pass-through, offline answers).
- `GET /cache/status` also reports `compact` (bytes, copies, playable tracks) and `preview` (bytes, cap) for the Server Storage meters.
- `playback.py`: shared playback across devices (`docs/shared-playback-design.md`), in memory on the library owner: `GET /playback/events` (SSE), `GET /playback/list`, `POST /playback/report|take|started|cancel|transfer`; proxied in remote mode. Client: `features/player/shared.ts` (follows the stream, mirrors another device), `handover.ts` (`control()` wraps every player control; reports while active), `DevicesMenu.tsx`; `localStorage["ametone.shared"]="off"` keeps a device out (solo-player tests). Guard: `python backend/tests/playback_check.py <url>`.
- `stats.py` / `stats_report.py`: listening stats as running totals only (per day, weekday-hour, per track; plays by source, HDD wake-ups, first-sound histograms, bytes streamed, Compact savings, preview reuse) in `<library>/.ametone/stats/stats.json`, held in memory and written back after changes. `POST /stats/listen` (the player sends one report per listen), `GET /stats?range=week|month|year|all` (tab data plus today's applicable stories; proxied in remote mode). `/library` items carry `listened` seconds. Guard: `python backend/tests/stories_check.py` (story text rules).
- `compact.py`: Compact copies (Opus 160 kbps WebM) of every track on the cache SSD under `compact/`, named `<track_id>__<hash(updated_at)>.webm`; one low-priority background thread makes missing ones (kicked after a save or edit, else every 10 min) and sweeps stale ones. `GET /library/{id}/audio?q=compact` serves it when ready (header `X-Ametone-Quality`).
- `fx_chain.py`: one filter graph for preview and export; loudness is measured on the processed mix (fixed gain + limiter), never single-pass `loudnorm`. Tone EQ is five bands (`EQ_BANDS`: 60 Hz, 250 Hz, 1 kHz, 3 kHz, 12 kHz, ±12 dB); an EQ profile is a gain per band. `eq_preset`/`eq_amount`/`bass`/`mid`/`treble` are the older model, still rendered unchanged for saved effect sets.
- `fx` query param of `POST /save`: the same `Fx` JSON, rendered by `_fx_export_cmd` in `downloader.py`. Without `fx` (library Effects tab, `reprocess_from_original`) the legacy single-field path in `process_audio` runs.
- Guard: `backend/tests/fx_chunk_check.py <audio file>` checks every effect for chunk join/alignment (project venv; set `AMETONE_SOFA` to a SOFA file to include headphone 3D locally).
- `POST /save` — download + process + save
- `POST /library/upload` — store a track rendered by a remote backend (same identity, sidecar and index as `/save`, via `record_saved_track`)
- `POST /upload` — local file ingest (stages one file for the download form)
- `POST /library/import` — drop-zone batch ingest straight into the library as unresolved tracks
- `POST /library/batch-edit` — find-match-alter across the library (rename_key / delete_key / replace_value)
- `GET /library/sizes` — bytes per track id (device offline planning; cached per path + updated_at)
- `GET|POST|PATCH|DELETE /library/*` — saved tracks; `POST /library/{id}/played` + `PATCH /library/{id}/favorite` for stats (sidecar-backed, survive DB rebuilds)
- `GET|POST|PATCH|DELETE /playlists/*` — playlists
- `GET|PUT|DELETE /facets/{field}/{value}/cover` — custom Browse-by thumbnails (`.ametone/facets/`)
- `GET|PUT /fx-presets` — the user's EQ profiles and Looks, Looks order and hidden built-ins (`fx_presets.py`; one JSON document in `.ametone/`, or the cache root without a library; proxied in remote mode)

## Compatibility policy

- Sidecars (`.ametone/meta/*.json`) are the source of truth (their `updated_at` too: the index keeps it on rebuild, because covers and offline copies are versioned by it); `metadata.db` is a disposable index rebuilt from them on startup. Tracks are keyed by `track_id` = `youtube_id__<hash8(cut + filename-base)>` — identity is source video + cut range + name-deriving metadata, so a different title/artist/album/composer (or custom filename) makes a sibling track sharing one archived original, while a same-name re-save updates in place (and replaces the audio file). Legacy ids (`youtube_id` plain / `youtube_id__<hash8(cut)>`) remain valid via a read-time fallback in `resolve_track_id`; discovered/imported local files use `loc<hash12>`. `POST /save/peek` dry-runs the identity so the UI can warn before overwriting. Discovery of unindexed audio files is manual-only (`POST /library/discover`, top-level by default, `?recursive=true` opt-in) and adopts hits as `unresolved` stub sidecars.
- New sidecar keys are **additive** and read with `.get(...)` defaults; DB migrations are additive `try: ALTER TABLE` statements. Updates must never require re-downloading tracks.
- A breaking sidecar change bumps `schema_version` and ships a read-time migration.
- The fixed seed `youtify-{name}` in `fx_chain.py` stays as it is: it predates the rename, and changing it changes how saved effects sound. The Youtify-to-Ametone move ran in 3.4-3.5 and is gone; upgrading from Youtify means a 3.5.x release first.

## Desktop (`desktop/`, `flake.nix`)

- `desktop/main.js`: Electron main. Picks a free `127.0.0.1` port, starts the backend (`AMETONE_BACKEND` launcher, else `python3 -m uvicorn` in the repo) with `CACHE_DIRECTORY` under app data and `AMETONE_LAUNCH_TOKEN`, sets that token as the `ametone_launch` cookie, loads the UI, stops the backend on quit. The backend's `launch_token` middleware refuses requests without it.
- `desktop/preload.js`: `window.ametoneDesktop` (`getLibrary`, `chooseFolder`, `setLibrary(dir|null)`): the local music folder lives in `desktop.json` (app data), because a save dir needs a backend restart. Remote addresses and the Access token are ordinary backend settings.
- Source plugins (ametone-ytdlp) are installed by the backend itself (Settings › Plugins, which allows installs from 127.0.0.1), into its cache folder; there is no separate yt-dlp updater any more.
- `flake.nix`: `packages.x86_64-linux.ametone-desktop` (nixpkgs default Python + audioop-lts, whose packages are binary-cached; built frontend; ffmpeg-full for rubberband/sofalizer; Deno; nixpkgs Electron). After changing `frontend/package-lock.json`, update `npmDepsHash` (`nix run nixpkgs#prefetch-npm-deps -- frontend/package-lock.json`).

## Docker / CI

- `Dockerfile` — multi-stage: a `node:22-slim` stage runs `npm ci && npm run build`, then `python:3.13-slim` copies `frontend/dist` and installs via `pip install .` (pyproject.toml). The image is core-only: no yt-dlp; `AMETONE_PLUGINS=ametone-ytdlp` adds it at start.
- Deno is copied into the image because the ametone-ytdlp plugin's yt-dlp needs a JavaScript runtime for YouTube.
- `YTDLP_AUTO_UPDATE=0` (older setting) skips plugin updates on start (`AMETONE_NO_PLUGIN_UPDATE`).
- A wiped cache directory or DB heals itself: the next library request rebuilds the DB from sidecars.
- `.github/workflows/docker-image.yml` — builds on `v*.*.*` tag push
- Entrypoint (`entrypoint.sh`) handles UID/GID mapping for volume permissions

## Dependency management

- `pyproject.toml` (PEP 621) — single source of truth. `pip install .` to install.
- Key deps: `fastapi`, `pydub`, `mutagen`, `Pillow`, `python-multipart` (yt-dlp belongs to the ametone-ytdlp plugin)
