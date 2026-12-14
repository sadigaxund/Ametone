# Offline storage, Settings and list headers design

Status: design locked 2026-12-01 (Stats added the same day), being built in the order below. Mocks:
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
| Automatic copies | Off until the user turns them on (revised 2026-12-02: a visitor's browser must not start downloading the library). Then: favorites, most played, recent; they only use space left over by kept items. When over budget, the least played go first. | One rule: "evict the least played" equals "keep the most played". |
| Quality | Global Offline Quality (Original / Compact), one setting for everything kept (superseded 2026-12-06: no per-item override). Streaming Quality: Original / Compact on Data (default) / Compact. | The library never shows quality. |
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

- **Progress, revised 2026-12-02 (mock https://claude.ai/artifact/QtwFnwGSu7vzVZctoTeE2R, R3 Quiet):** no rings anywhere. Every copy on this device is an arrow (pink kept, grey automatic, amber waiting for space, pink softly pulsing while downloading); a track that only streams gets a grey cloud. The list header's Keep Offline arrow pulses pink while downloading; progress is in the tooltip and the meta line only.

## Player

- **P1:** Shuffle · Previous · Play · Next · Repeat, with Sleep and Up Next on a small row underneath. The mini bar is unchanged (Previous · Play · Next).
- **Shuffle:** on or off. **Repeat:** off → list → one track.
  - **Shuffle on, Repeat off:** each track once, then stop.
  - **Shuffle on, Repeat on:** a new shuffle each pass, never starting on the track that just played.
  - **Repeat off without shuffle:** stops at the end of the list. Today the list always wraps.
- **Play order:** fixed when playback starts, and a history of played tracks is kept. Previous walks back through that history, including "Play next" tracks and reshuffles.
- **Previous after 3 s:** past 3 s into a track, Previous restarts it, and a second press goes to the previous track. `previousOrRestart` already does this; the on-screen button calls `step(-1)` today.

## Settings

The page has one card per section. A section index on the left scrolls the page and marks the current section; on a phone the index is hidden and the sections stack (superseded: no chips on a phone). Every description is one line at 12 px (superseded 2026-12-06: one line on a computer, may wrap to two on a phone, never cut). Sections that don't apply are hidden.

1. **Library**
   - **Location:** This Computer / Ametone Server.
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
   - **Header:** a red "Remove All" button (superseded: the button is a plain "Clear"). It asks first, then empties the device and keeps it empty: nothing stays kept and automatic copies turn off (revised 2026-12-01: it used to download everything again at once).
   - **Usage meter:** kept / automatic / free, plus free space on the disk.
   - **Settings:** Offline Budget (GB), Offline Quality, Streaming Quality, Automatic Copies, Download On (Wi-Fi Only / Any Network; phones only).
   - **Kept Offline list:** each row shows an icon, the name, "182 of 230 · 19.4 GB" and "N waiting" if any, then an Original/Compact dropdown and ×. Add opens a picker.
3. **Server Storage** (only where the library lives)
   - Three meters together: Hot Tier, Compact Copies, Preview Cache.
   - Then Hot Tier Size and Preview Cache Size.
   - No refresh button: the hot tier syncs every 30 minutes and when its size changes.
4. **Display:** Interface Size; Daily Stories (on by default: full screen on the first open of the day; the Stats tab always shows them). Added 2026-12-02.
5. **Maintenance**
   *Superseded 2026-12-03: Maintenance is merged into Server Storage (docs/spec/settings.md SET-18).*
   - Find New Files: a Subfolders switch and a Scan button.
   - Rebuild Index.

## App header and start view

- The four header tabs (Download · Library · Stats · Settings) have equal widths and an icon each. On a phone, inactive tabs show only their icon and the active tab shows icon and label (it takes the spare width).
- The app opens on the Library, the logo goes to the Library, and closing the daily stories lands on the Library.

## Stats

Mock: https://claude.ai/artifact/PerGxr2WEFUZokv6A9dC7d (version 6).

- **Data, no history.** Three running totals, kept on the library owner (sidecar-style files in `.ametone/stats/` are the truth, the DB indexes them): per day (seconds listened, plays), per weekday-hour (seconds), per track (seconds listened, finishes, skips). Plus counters for storage and speed: plays by source (device / SSD / HDD / Compact stream), HDD wake-ups, time to first sound samples per source (kept as a small fixed-size histogram), bytes streamed per month, device-cache hits, preview chunk reuse. Existing `play_count` / `last_played` stay and seed the per-track totals. Nothing leaves the server.
- **Left out:** effects usage, per-device split, how playback was started (playlist vs shuffle).
- **Tab layout** (range Week · Month · Year · All, equal-width segments):
  - Stories (below).
  - Listening: tiles Time listened · Plays · Streak (with best) · Different tracks; calendar heatmap (year, minutes per day, single pink ramp); weekday × hour heatmap; Top (Tracks · Artists · Albums · Genres; rank number on the card's left edge, centred on its title + bar; value "9 h 18 min · 41 plays") beside Lists (Forgotten favourites, Never played, Most skipped, Always finished, On repeat: icon, number, label in fixed columns). Top and Lists rows share their centres and card height.
  - Library: tiles Tracks · Total length · On disk (formats as a small bar, "Mostly FLAC (58%)") · Artists; Added per month (full width, 12 thin bars ≤ 22 px with a month letter each); Decades | Genres (equal 6-row cards); Missing metadata (No cover, No album, No year, No genre, Unresolved, each with a count and Show).
  - Storage and speed: where plays came from (stacked bar + HDD wake-ups); time to first sound per source (log axis 10 ms – 10 s, filled 12 px median and hollow 12 px slowest 5%, never overlapping, labels Device / SSD / HDD / Compact); Data streamed (full width, thin bars); tiles Device cache hit rate · Saved by Compact copies · Preview chunks reused.
  - No card subtitles like "Each opens in the Library". "Time to first sound" is a chart, never a tile.
- **Stories.** Rules with thresholds, each with a list query; only rules that apply are used, never technical ones (no SSD, cache or speed stories). Five per day, fixed all day; "More" shows the next five of today's applicable rules, each once per round, then starts over.
  - Full screen once a day, on the first app open: tap right for next, left for back; no close button on the card (swipe down or Back on a phone, Esc or a click on the dimmed area on desktop; on desktop the story is a centred card over the dimmed Library). Progress segments on top, kind line (icon + name) under them.
  - In the Stats tab: desktop mosaic (one big, four small); phone a swipe row with dots; "More" at the right under them.
  - Text: at most 3 lines on the smallest card (enforced by a check), a number never splits from its word (no-break space), no full stops, no commas in the big line, one idea per line with the detail in the line underneath, `text-wrap: balance`, a short variant per rule for long names, then "…". The highlighted part is white, the rest 72% white.
  - Examples: "**5 favourites** have gone quiet / Not played in 90 days"; "**41 hours** of music in November / 6 hours more than October"; "**Paper Satellites** on repeat / 9 full plays of all 62 minutes"; "**12 new tracks** still unplayed / Some have waited since March"; "**Orla Fenn** kept you company / 12 hours, your most played artist".
  - A story's button opens a temporary list in the Library with the shared header: kind "From Your Stats", "‹ Stats" link above, round Play, bar [Shuffle | Save as Playlist | ⋮]. It is forgotten when left unless saved. The Lists and Missing metadata rows open the same kind of list.
- **Library touches:** the list header's meta line adds "N plays · X listened"; the track tooltip adds time listened.

- **Number cards, revised 2026-12-01 (mock https://claude.ai/artifact/7RwMH7x57Qwzn4bGeZ7QEc, design A):** all eleven cards have the same rows: label with an icon on the right, value, then a change (green badge) or a plain detail, and an optional bar pinned to the bottom, so a row of cards lines up. Built as `components/local/StatTile.tsx` until my-you-eye's StatCard has a detail line (#142) and a footer (#143). With no stories today, one muted line says they come after a few days of listening.

- **Top card, revised 2026-12-02 (mock https://claude.ai/artifact/X2ovcFrFBXgsH8U3E2kWCK, option D):** number one large with its cover (round for artists; a group's custom or first-track cover as in Browse), "#1 This Month" (the range) in pink, then its sub, time and plays; two to five as a compact list with only the time (plays in the tooltip). No bars. Note "By time listened" (not on phones). The Library card is "Genres in Library", "By number of tracks".

## Listening fields in sort, filter and dynamic playlists (approved 2026-12-02)

Mock: https://claude.ai/artifact/X2ovcFrFBXgsH8U3E2kWCK (board "Listening fields").

- **Fields:** Plays, Time Listened, Last Played, Skips, Plays, Last 30 Days (per track, from Stats; `/library` items carry them). Favorite stays a filter.
- **Sort:** a "Listening" group in the sort picker after the track fields and before Custom Tags; Plays and Last Played move into it.
- **Filter popup:** the middle control follows the field's kind. Text: Contains / Is not. Number: At least / At most and a value (Time Listened takes "1 h", "30 min"). Date: In the last / Not in the last / Never, an amount and Days / Weeks / Months. Chips read "Plays ≥ 10", "Last Played in the last 4 weeks", "Genre is not Podcast".
- **Dynamic playlist form:** the same rules (all must match), Sort by, Limit (All · 10 · 25 · 50 · 100), "N tracks now · updates as you listen". Starting points fill the form: Most Played (Plays ≥ 5, Time Listened ↓, 25), On Repeat (Plays This Month ≥ 3, ↓, 25), Recently Played (Last Played in the last 2 weeks, ↓, 50), Forgotten Favorites (Favorite, Last Played not in the last 3 months, Plays ↓), Never Played (Last Played never, Date Added ↓), Often Skipped (Skips ≥ 3, ↓).
- **Rules stay additive:** a filter is `{field, value}` as before, plus optional `op` (`contains` default, `not`, `gte`, `lte`, `within`, `not_within`, `never`) and `unit` (`d`/`w`/`m`); the sort gains an optional `limit`. Old playlists read unchanged.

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
8. App header tabs and Library as the start view.
9. Stats: rollups and counters on the server, then the tab, then stories.

Each step needs proof (measurements or screenshots) and the user's go before the next.

## Checklist

Tick an item (`[x]`) in the same commit that builds it. A session that starts after a compaction reads this list first.

**1. Measure, then fix bandwidth**
- [x] Measure the time to first sound on a throttled connection, with and without the service worker. Baseline (3 × 74 MB FLAC, headless Chromium, throttling proxy): at 3 MB/s, no worker 574 / 581 ms, old worker 809 / 789 ms with the link saturated by its prefetch; at 0.5 MB/s, no worker 736 / 1024 ms, old worker 1301 / 2580 ms
- [x] Cache-on-play no longer downloads the whole file while it streams (the worker never downloads; the page engine holds downloads while a track loads and for 15 s after it starts)
- [x] App start no longer prefetches the server's whole plan; it is sized by the device budget and resumable
- [x] Cached Range requests don't re-read the whole stored file for each seek (File.slice)
- [x] Measure again: at 0.5 MB/s 705 / 1021 ms (same as no worker); idle link fully used for downloads (222 MB in 60 s at 4 MB/s); a stored track plays with no network bytes

**2. Compact copies (server)**
- [x] Opus 160 kbps transcode (WebM) on the cache SSD (`compact.py`), made right after a save or edit
- [x] Backfill pass for existing tracks; rebuilt when missing or stale (`updated_at`); one at a time at low priority
- [x] Audio route takes `q=compact` (falls back to the original, `X-Ametone-Quality` says which); `/config` has `compact`
- [x] Removed when a track is deleted or re-saved (swept every scan)

**3. Offline engine (browser)**
- [x] OPFS store with resumable chunked downloads (1 MB, a dedicated worker with sync access handles), served by the service worker with Range support
- [x] `navigator.storage.persist()` requested
- [x] Device budget; kept items first, never evicted automatically; overflow marked "waiting for space" (engine; UI comes with Settings)
- [x] Automatic copies (favorites, most played, recent) fill only the leftover space; least played evicted first
- [x] Per-kept-item quality override; global Offline Quality default
- [x] Streaming Quality: Original / Compact on Data (default) / Compact; Wi-Fi detection on Android only (player logic; the setting itself comes with Settings)
- [x] Download On: Wi-Fi Only / Any Network (phones) (engine logic; the setting comes with Settings)
- [x] Background Fetch for big batches (Chromium phones; a stalled batch goes back to the page's downloader)
- [x] A kept playlist also keeps tracks added to it later (resolved on every sync)
- [x] Offline copies are keyed by track_id (URL `t=`), not the numeric id, and the index keeps the sidecar's `updated_at` on rebuild (it used to reset it on every restart, which re-fetched covers and would have invalidated every offline copy)
- [x] Old `ametone-audio-v1` cache dropped instead of moved: it was keyed by numeric ids, which change when the index is rebuilt
- [x] Desktop app uses the same offline engine and settings as a browser (its backend's separate audio copy removed; the shell keeps one port so page storage survives restarts)

**4. Library**
- [x] S3 mark at the start of the artist line: plain `arrow-down-to-line`; pink kept, grey automatic, amber dashed waiting, thin ring downloading, none streams
- [x] "Keep Offline" in the track ⋮ and playlist ⋮ menus
- [x] Track menu "Download" renamed "Save File"
- [x] F2: "On This Device" sidebar source with a count (phone: source picker)
- [x] F3: "Only on this device" switch in the Filter popover, shown as a chip
- [x] No new toolbar button
- [x] One header for artists, albums, genres, playlists, Favorites and On This Device (replaces FacetHero)
- [x] Header: blurred-cover hero, 140 px cover (112 px phone, round for artists), small kind label ("Built-in" for Favorites and On This Device), name, meta line (tracks · duration · size)
- [x] Header back: "‹ Browse" link above it, only when opened from Browse
- [x] Header actions: round pink Play, then a fixed 36 px translucent bar [Shuffle | Keep Offline | ⋮]
- [x] Keep Offline button: plain arrow like Sleep, pink when all stored; thin ProgressRing centred inside the bar while downloading; the bar never changes width or height
- [x] "182 of 230 offline" (pink) in the meta line while downloading, gone when done
- [x] On This Device header: Storage button to Settings instead of Keep Offline
- [x] Stopping Keep Offline on a large item asks first

**5. Settings**
- [x] One card per section; section index on the left (no chips on a phone: hidden, sections stack; superseded) that scrolls and marks the current section
- [x] Every description one line at 12 px; sections that don't apply hidden
- [x] Library: Location segmented control
- [x] Servers list: grip, status dot (green answers, red down), address, key mark if a token is set, response time or "Down", chevron
- [x] Every address tested each minute and on Check Now (backend reports per-address results)
- [x] The server in use shown by a highlighted row, not a label
- [x] Inline editor: Address; Cloudflare Access ID + secret for that server only (secret placeholder "Saved"); test result, Remove, Cancel, Save & Test right under the fields
- [x] Add Server opens the same form, empty
- [x] Settings model: a list of servers with per-server tokens; the old global token copied onto every existing address once
- [x] Storage & Offline: red "Remove All" in the header (superseded: now a plain "Clear"), with a confirm dialog that states the space freed
- [x] Usage meter: kept / automatic / free, plus free space on the disk
- [x] Rows: Offline Budget, Offline Quality, Streaming Quality, Automatic Copies, Download On
- [x] Kept Offline list: icon, name, "182 of 230 · 19.4 GB" (+ "N waiting"), ~~Original/Compact dropdown~~ (removed 2026-12-06), ×; Add opens a picker; one line on a phone
- [x] Server Storage: three meters together (Hot Tier, Compact Copies, Preview Cache), then Hot Tier Size and Preview Cache Size; no refresh button
- [x] Display: Interface Size
- [x] Maintenance: Find New Files (Subfolders switch + Scan) and Rebuild Index
- [x] "Offline Copy" text row and old Device Cache row removed (replaced by the meter)

**6. Player**
- [x] P1 row: Shuffle · Previous · Play · Next · Repeat; Sleep and Up Next on a small row under it; mini bar unchanged
- [x] Shuffle on/off; Repeat off → list → one track
- [x] Repeat off stops at the end of the list (today it wraps)
- [x] Shuffle + Repeat: new shuffle each pass, never starting on the track that just played
- [x] Play order fixed at start, with a history; Previous retraces what was heard (queue and reshuffles included)
- [x] On-screen Previous restarts past 3 s; a second press goes back
- [x] Shuffle button in list headers plays the list shuffled

**7. Browse**
- [x] All Tracks + Browse merged into "Browse", first in the sidebar
- [x] Cover row with "Show All N" ("All N" on a phone) opening the full grid in place; "Show Less" folds it
- [x] Same cover size in the row and the grid
- [x] Track list below the covers
- [x] Old `#/library/browse` links still land on Browse

**8. Header and start view**
- [x] Header tabs Download · Library · Stats · Settings: equal widths, an icon each
- [x] Phone: inactive tabs icon-only, the active one icon + label
- [x] App opens on the Library; the logo goes to the Library

**9. Stats**
- [x] Server: per-day, per-weekday-hour and per-track rollups (seconds, plays, finishes, skips) in `.ametone/stats/stats.json`, held in memory instead of a DB index (one small document), seeded from play_count / last_played
- [x] Player reports seconds listened, finish and skip (no per-listen log kept)
- [x] Storage/speed counters: plays by source, HDD wake-ups, first-sound histogram per source, bytes streamed per month, device-cache hits, preview chunk reuse
- [x] `GET /stats?range=` with everything the tab shows
- [x] Stats tab: range segments of equal width
- [x] Listening tiles: Time listened, Plays, Streak (best), Different tracks
- [x] Calendar heatmap and weekday × hour heatmap (single pink ramp, hover values)
- [x] Top card (Tracks/Artists/Albums/Genres; rank on the left edge centred on title + bar; "time · plays") and Lists card share row centres and height
- [x] Library tiles (On disk with formats bar), Added per month (thin bars, month letters), Decades | Genres equal cards, Missing metadata with Show
- [x] Storage and speed: sources bar + wake-ups, first-sound log-axis dots (equal 12 px, no overlap), Data streamed, three tiles
- [x] No card subtitles; first sound never a tile
- [x] Story rules with thresholds and list queries; never technical; only applicable ones
- [x] Five a day, fixed all day; "More" cycles the rest, each once per round
- [x] Story text: ≤ 3 lines on the smallest card (check: `backend/tests/stories_check.py`), no-break number + word, no full stops or big-line commas, balanced, short variant + "…"
- [x] Daily full-screen stories on the first app open; tap right/left; no close button; swipe down / Back / Esc / dimmed click closes; lands on the Library
- [x] Desktop mosaic (1 big + 4 small); phone swipe row with dots; "More"
- [x] Temporary list view: "From Your Stats", "‹ Stats", round Play, [Shuffle | Save as Playlist | ⋮], forgotten unless saved
- [x] List header meta "N plays · X listened"; track tooltip adds time listened
- [x] Top card option D; "Genres in Library"
- [x] `/library` items carry skips and plays in the last 30 days (named "Plays, Last 30 Days": a rolling window, so the 1st of a month is not empty)
- [x] Sort: Listening group (Plays, Time Listened, Last Played, Skips, Plays This Month)
- [x] Filter popup: text / number / date controls; chips in words
- [x] Dynamic playlist form: typed rules, Sort by, Limit, starting points

