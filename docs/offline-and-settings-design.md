# Offline storage, Settings and list headers design

Status: design locked 2026-12-01, not built. Mocks:
- Library marks, filter and Keep Offline: https://claude.ai/artifact/H6bGvHMyKE337zoeZbhDuf (options S, F and K)
- Settings page and server editor: https://claude.ai/artifact/U4nCkSh1QgUWLXLkDkH293 (version 2)
- Player shuffle and repeat, merged Browse, list header: https://claude.ai/artifact/CYNrHKTzzjhK5QwxVvAyFg (P1, section 2, A2)

Goal: tracks play instantly and offline on phones and desktops. A first play over the network could take minutes because the files are large (about 100 MB each), the HDD spins up, and the service worker competes with playback for bandwidth.

## Decisions

| Topic | Choice | Why |
| --- | --- | --- |
| Where it is stored | Browser: OPFS, downloaded in resumable chunks, served by the service worker with Range support. Desktop app: real files through its existing offline copy (`remote.sync_offline`). | Chunks survive the service worker being stopped (Chrome stops a single event after about 5 minutes); OPFS handles large files. |
| Persistence | Ask `navigator.storage.persist()` | Without it, Chrome may wipe the whole site under storage pressure. Installed apps usually get it without a prompt. |
| Quota | Chrome allows a site about 60% of the disk, on Android and desktop alike | 10–20 GB for 100–200 tracks is fine. |
| Same code for phone and desktop browsers | Yes | Differences: Background Fetch (Chromium) for big batches, and Wi-Fi detection only on Android. |
| Kept items | Never evicted automatically. What doesn't fit waits ("waiting for space"), and Settings shows how much is missing, with three fixes: raise the budget, switch to Compact, keep less. | Silently dropping something the user chose is the confusing case. |
| Automatic copies | Favorites, then most played, then recent; they only use space left over by kept items. When over budget, the least played go first. | One rule: "evict the least played" equals "keep the most played". |
| Quality | Global Offline Quality (Original / Compact), plus a per-kept-item override, only in Settings. Streaming Quality: Original / Compact on Data (default) / Compact. | The library never shows quality. |
| Compact copies | Opus 160 kbps, stored on the server's cache SSD; made at save time, plus a backfill pass for existing tracks. Disposable, rebuilt from the originals. About 1/6 the size. | Seeking breaks in an on-the-fly transcode, and the CPU work would repeat. The SSD keeps the HDD idle. "Compact", not "preview" (preview means the effects preview). |
| Kept item | A track, playlist, album, artist or Favorites. A kept playlist also keeps tracks added later. | |
| Existing "Download" menu item | Renamed "Save File" (it saves a file to the device's Downloads folder) | Keep Offline is the new action. |

## Library

- **Track mark (S3):** a small plain download arrow (`arrow-down-to-line`) at the start of the artist line.
  - Pink: kept by you.
  - Grey: an automatic copy.
  - Amber dashed: waiting for space.
  - Thin ring: downloading.
  - No mark: streams from the server.
- **Filter:** both of these.
  - **F2:** "On This Device", a sidebar source under Favorites with a count; on a phone it is in the source picker.
  - **F3:** an "Only on this device" switch in the Filter popover, shown as a chip when on.
  - No extra toolbar button.
- **Keep Offline (K1 + K2):**
  - A "Keep Offline" item in the track ⋮ menu and in the playlist ⋮ menu.
  - The open list's header has the toggle.
- **Browse:** All Tracks and Browse merge into one view, "Browse", which is the first sidebar entry.
  - Its cover row has "Show All" ("All 48" on a phone), which opens the full grid in place.
  - The covers stay the same size in the open grid. Today the row uses `w-24 sm:w-36` and the grid uses MediaGrid's default size.
  - "Show Less" folds the grid back. The track list stays below it.
- **List header (H1 + A2):** one header for every list: artists, albums, genres, playlists, Favorites and On This Device. It replaces `FacetHero`.
  - **Cover:** today's blurred-cover hero; 140 px cover (112 px on a phone); round for an artist.
  - **Text:** the kind as a small label ("Built-in" for Favorites and On This Device), then the name, then a meta line (tracks · duration · size).
  - **Back:** a small "‹ Browse" link above the header, shown only when opened from Browse.
  - **Actions:** a round pink Play, then one fixed-size translucent bar `[Shuffle | Keep Offline | ⋮]`, 36 px tall.
  - **Keep Offline in the bar:** works like the Sleep button. A plain arrow that turns pink once everything is stored; while downloading, a thin `ProgressRing` centred inside the bar.
  - **Count:** "182 of 230 offline" (pink) moves into the meta line. The bar never changes width or height.
  - **On This Device:** has a Storage button that opens Settings, instead of Keep Offline.

## Player

- **P1:** Shuffle · Previous · Play · Next · Repeat, with Sleep and Up Next on a small row underneath. The mini bar is unchanged (Previous · Play · Next).
- **Shuffle:** on or off. **Repeat:** off → list → one track.
  - **Shuffle on, Repeat off:** each track once, then stop.
  - **Shuffle on, Repeat on:** a new shuffle each pass, never starting on the track that just played.
  - **Repeat off without shuffle:** stops at the end of the list. Today the list always wraps.
- **Play order:** fixed when playback starts, and a history of played tracks is kept. Previous walks back through that history, including "Play next" tracks and reshuffles.
- **Previous after 3 s:** past 3 s into a track, Previous restarts it, and a second press goes to the previous track. `previousOrRestart` already does this; the on-screen button calls `step(-1)` today.

## Settings

The page has one card per section. A section index on the left scrolls the page and marks the current section; on a phone the index becomes a row of chips. Every description is one line at 12 px. Sections that don't apply are hidden.

1. **Library**
   - **Location:** This Computer / Youtify Server.
   - **Servers:** a list where each row has a drag grip, a status dot, the address, a key mark if it has an Access token, the response time ("Down" in red if it doesn't answer), and a chevron.
     - Every address is tested each minute and on Check Now.
     - The server in use is shown by a highlighted row, not a text label.
     - Clicking a row opens it in place:
       - the Address field;
       - Cloudflare Access ID and secret for that server only (the secret's placeholder says "Saved");
       - the test result, Remove, Cancel, and Save & Test, directly under the fields.
     - Add Server opens the same form, empty.
   - **Token migration:** the old global Access ID and secret move onto every existing address once, so nothing disconnects.
2. **Storage & Offline** (this device)
   - **Header:** a red "Remove All" button. It asks first: "Frees N GB on this device. Your kept items stay in the list and download again."
   - **Usage meter:** kept / automatic / free, plus free space on the disk.
   - **Settings:** Offline Budget (GB), Offline Quality, Streaming Quality, Automatic Copies, Download On (Wi-Fi Only / Any Network; phones only).
   - **Kept Offline list:** each row shows an icon, the name, "182 of 230 · 19.4 GB" and "N waiting" if any, then an Original/Compact dropdown and ×. Add opens a picker.
3. **Server Storage** (only where the library lives)
   - Three meters together: Hot Tier, Compact Copies, Preview Cache.
   - Then Hot Tier Size and Preview Cache Size.
   - No refresh button: the hot tier syncs every 30 minutes and when its size changes.
4. **Display:** Interface Size.
5. **Maintenance**
   - Find New Files: a Subfolders switch and a Scan button.
   - Rebuild Index.

## Build order

1. Measure the time to first sound on a throttled connection. Then fix the two bandwidth problems in `frontend/public/sw.js`:
   - Cache-on-play downloads the full file while the stream plays.
   - Every app start prefetches the server's whole hot-tier plan.
2. Compact copies on the server: transcode, backfill, and an audio quality parameter.
3. The offline engine: OPFS chunks, the budget, the eviction rules, `persist()` and Background Fetch.
4. Library marks, filters, Keep Offline and the list header.
5. The Settings rework, including per-server tokens.
6. Player shuffle and repeat, history-based Previous, and restart on Previous.
7. The merged Browse view.

Each step needs proof (measurements or screenshots) and the user's go before the next.

## Checklist

Tick an item (`[x]`) in the same commit that builds it. A session that starts after a compaction reads this list first.

**1. Measure, then fix bandwidth**
- [ ] Measure the time to first sound on a throttled connection, with and without the service worker (baseline numbers recorded here)
- [ ] Cache-on-play no longer downloads the whole file while it streams
- [ ] App start no longer prefetches the server's whole plan; it is sized by the device budget and resumable
- [ ] Cached Range requests don't re-read the whole stored file for each seek
- [ ] Measure again and record the after numbers

**2. Compact copies (server)**
- [ ] Opus 160 kbps transcode on the cache SSD, made at save time
- [ ] Backfill pass for existing tracks; rebuilt when missing or stale (`updated_at`)
- [ ] Audio route takes a quality parameter (Original / Compact)
- [ ] Removed when a track is deleted or re-saved

**3. Offline engine (browser)**
- [ ] OPFS store with resumable chunked downloads, served by the service worker with Range support
- [ ] `navigator.storage.persist()` requested
- [ ] Device budget; kept items first, never evicted automatically; overflow marked "waiting for space"
- [ ] Automatic copies (favorites, most played, recent) fill only the leftover space; least played evicted first
- [ ] Per-kept-item quality override; global Offline Quality default
- [ ] Streaming Quality: Original / Compact on Data (default) / Compact; Wi-Fi detection on Android only
- [ ] Download On: Wi-Fi Only / Any Network (phones)
- [ ] Background Fetch for big batches (Chromium)
- [ ] A kept playlist also keeps tracks added to it later
- [ ] Move the existing `youtify-audio-v1` cache into the new store once
- [ ] Desktop app uses its on-disk offline copy with the same settings

**4. Library**
- [ ] S3 mark at the start of the artist line: plain `arrow-down-to-line`; pink kept, grey automatic, amber dashed waiting, thin ring downloading, none streams
- [ ] "Keep Offline" in the track ⋮ and playlist ⋮ menus
- [ ] Track menu "Download" renamed "Save File"
- [ ] F2: "On This Device" sidebar source with a count (phone: source picker)
- [ ] F3: "Only on this device" switch in the Filter popover, shown as a chip
- [ ] No new toolbar button
- [ ] One header for artists, albums, genres, playlists, Favorites and On This Device (replaces FacetHero)
- [ ] Header: blurred-cover hero, 140 px cover (112 px phone, round for artists), small kind label ("Built-in" for Favorites and On This Device), name, meta line (tracks · duration · size)
- [ ] Header back: "‹ Browse" link above it, only when opened from Browse
- [ ] Header actions: round pink Play, then a fixed 36 px translucent bar [Shuffle | Keep Offline | ⋮]
- [ ] Keep Offline button: plain arrow like Sleep, pink when all stored; thin ProgressRing centred inside the bar while downloading; the bar never changes width or height
- [ ] "182 of 230 offline" (pink) in the meta line while downloading, gone when done
- [ ] On This Device header: Storage button to Settings instead of Keep Offline
- [ ] Stopping Keep Offline on a large item asks first

**5. Settings**
- [ ] One card per section; section index on the left (chips on a phone) that scrolls and marks the current section
- [ ] Every description one line at 12 px; sections that don't apply hidden
- [ ] Library: Location segmented control
- [ ] Servers list: grip, status dot (green answers, red down), address, key mark if a token is set, response time or "Down", chevron
- [ ] Every address tested each minute and on Check Now (backend reports per-address results)
- [ ] The server in use shown by a highlighted row, not a label
- [ ] Inline editor: Address; Cloudflare Access ID + secret for that server only (secret placeholder "Saved"); test result, Remove, Cancel, Save & Test right under the fields
- [ ] Add Server opens the same form, empty
- [ ] Settings model: a list of servers with per-server tokens; the old global token copied onto every existing address once
- [ ] Storage & Offline: red "Remove All" in the header, with a confirm dialog that states the space freed
- [ ] Usage meter: kept / automatic / free, plus free space on the disk
- [ ] Rows: Offline Budget, Offline Quality, Streaming Quality, Automatic Copies, Download On
- [ ] Kept Offline list: icon, name, "182 of 230 · 19.4 GB" (+ "N waiting"), Original/Compact dropdown, ×; Add opens a picker; one line on a phone
- [ ] Server Storage: three meters together (Hot Tier, Compact Copies, Preview Cache), then Hot Tier Size and Preview Cache Size; no refresh button
- [ ] Display: Interface Size
- [ ] Maintenance: Find New Files (Subfolders switch + Scan) and Rebuild Index
- [ ] "Offline Copy" text row and old Device Cache row removed (replaced by the meter)

**6. Player**
- [ ] P1 row: Shuffle · Previous · Play · Next · Repeat; Sleep and Up Next on a small row under it; mini bar unchanged
- [ ] Shuffle on/off; Repeat off → list → one track
- [ ] Repeat off stops at the end of the list (today it wraps)
- [ ] Shuffle + Repeat: new shuffle each pass, never starting on the track that just played
- [ ] Play order fixed at start, with a history; Previous retraces what was heard (queue and reshuffles included)
- [ ] On-screen Previous restarts past 3 s; a second press goes back
- [ ] Shuffle button in list headers plays the list shuffled

**7. Browse**
- [ ] All Tracks + Browse merged into "Browse", first in the sidebar
- [ ] Cover row with "Show All N" ("All N" on a phone) opening the full grid in place; "Show Less" folds it
- [ ] Same cover size in the row and the grid
- [ ] Track list below the covers
- [ ] Old `#/library/browse` links still land on Browse

