# Plan: Round 6 and After

Everything agreed in the review of 2026-12-03/04, in build order. Mocks: https://claude.ai/artifact/XCWx68YJe82VuoUPtDKLoG (v1 had sections 1-10; v2/v3 have the reworked ones). Each phase ends with `npm run validate`, the suites, screenshots and a commit. Nothing is merged to main or released without the owner.

## 1. Bugs and Small Fixes
- [x] Desktop app: switching library mode (own folder / server) hung on endless loading; the app must restart its server and reload itself. Same for the Android app after changing server.
- [x] Sidebar: Pinned rows cannot be dragged (playlists use the same code); fix, keep reordering.
- [x] Playlist track drag: on release the old track flashes back in the drop spot for a moment before the new order shows.
- [x] Plugins: a failed install (e.g. a name that doesn't exist) must not add the plugin to the list.
- [x] Plugins: remove the built-in name list (`plugins.KNOWN`, which names the YouTube plugin); neither the server nor the app names any plugin, placeholders included.
- [x] Users: vertically align the Add row (name, password, Add).
- [x] Edit Playlist dialog: remove "Add tracks from any track's ⋮ menu."
- [x] Silence detection: drop pydub and use ffmpeg's `silencedetect` (one dependency less, works on any Python). (done; the old check was not the 5-10 s wait: it took 0.04 s plus loading. Timing that wait is still open, below.)
- [x] Time the 5-10 s wait before the first play of a new link. Measured 2026-12-04 (two YouTube links, ~11-12 s to the first sound): YouTube's details 3.3 s, then the audio 7.8 s, of which yt-dlp waits 5 s on purpose ("Sleeping 5.00 seconds as required by the site") and the transfer takes under 1 s; decoding, loudness and the first chunk 0.5 s. Reusing the details for the download was tried: YouTube answers 403 to the saved stream address, so it reads the page again. Nothing on Ametone's side is left to cut; the wait is yt-dlp's and YouTube's.
- [x] Address fields (sign-in, servers, Public Address): a missing scheme means `https://`, except a bare IP or `localhost`, which get `http://`; show the address that will be used.
- [x] Download Finished Sound: a small play button beside it, so the Tap can be heard while Tap is already chosen.

## 2. Settings
- [x] Descriptions (D2): one short line, written to fit one line on a computer; on a phone it may wrap to two, never cut. Details go behind an (i).
- [x] Merge Maintenance into Server Storage (Rebuild Index, Find Unindexed Files, Library Write Delay).
- [x] Plugins rows (mock 8): name, version, state badge (Active, Installing, Not Found, Failed to Load); a spinner in the switch slot while installing; failures stay on their row with Details (the full log in a dialog, with Copy); no loose log under the field. Add Plugin's (i) explains where names are looked up (PyPI, Git or zip links).
- [x] This Device's Name moves to Account (next to the signed-in devices) when sign-in is on; stays in Display otherwise.
- [x] Placeholders: no label repeats, no "…"; example values where they help ("e.g. Beethoven", "e.g. Moonlight Sonata", "e.g. 1801"); "(Enter to add)" dropped (a ↵ hint needs TagInput support: noted for my-you-eye); the other fields as listed in the review (Text to find, Leave empty to remove, Name / Value, Current password / New password, Find a track).

## 3. Preview Card
- [x] Alignment: bars start and end on the card's content edges; the play button lines up with the start handle, Before / After with the end handle.
- [x] Trim times (T2): "Trim 0:00–2:07" in the bottom row; nothing under the bars. Times in the app font with fixed-width digits (no monospace).
- [x] Typing a time: editable in place, same font, size and position; only an underline shows hover, typing and invalid. Enter or clicking away applies, Escape restores.
- [x] Bars in one colour: no colouring by which effects were heard, no dotted line for unrendered parts. After keeps updating as pieces are measured, as today. Before / After stays as the sound switch.

## 4. Background
- [x] Performance: rain drawn in one canvas (with the ripples) instead of 44 animated elements; the background at 30 frames per second; paused while scrolling, dragging or typing and while the window is not focused; rain density lowers itself if frames drop. The look stays the same. Report what changed and the measured difference (Zen/Firefox, Chrome, Electron, Android). Measured in headless Chromium (software drawing, 1600x900): mist + steady rain + ripples 35 -> 60 fps (main thread 155 -> 130 ms/s); rain + ripples alone 168 -> 80 ms/s; Glow 29 -> 48 fps. Still to check by the owner in Zen and on Android.
- [x] Fog reacts to music: setting Off · Gently (F1, today's breathing) · Bands (F2, a cloud each for lows, mids and highs).
- [x] Background picker (mock 12): small live picture cards: Fog, Aurora, Motes, Waves, None; below it only the options for the chosen look (Fog: Still / Glow / Mist). Colours (Rain Blue / From the Cover) and Reacts To Music (Off / Gently / Bands, replacing "Breathes with the Music") apply to every look.
- [x] New patterns beside Fog: Aurora, Motes (beam B2: one soft beam wandering and changing angle), Waves. Settings › Display › Background: Fog · Aurora · Motes · Waves · Off; rain and ripples stay separate switches. Each reacts like the fog (Gently / Bands).

## 4b. Review After Phase 4 (2026-12-04)
- [x] From the Cover in the Android app (covers from another address could not be read: CORS).
- [x] Account and Users on phones: wide controls wrap in their own column (labels broke one letter per line).
- [x] Background picker: one row, scrolling sideways with faded edges.
- [x] Info tooltips wrap at a reading width.
- [x] Stats keeps its range and Top tab.
- [x] ~~Android app: no Import tab; files are imported from Library › Unresolved (always listed there).~~ Superseded 2026-12-04: the app has an Import tab (section 15.4f).
- [x] Player: a track that errors or stays stuck loading is reloaded once from the server at the same place, and the cause is logged (renderer.log / Android log); the offline worker falls back to the server when a stored copy cannot be read. Android lock-screen updates only on changes.
- [ ] Playback halt after a pause with Background Sound (desktop, 2026-12-04; earlier on a phone after ~2 min): not reproduced. Lead: the track had just been hearted, so its offline copy was made mid-play and later requests were answered by the offline worker (the failed seek never reached the server). If it happens again, renderer.log now has the cause.

## 5. Lists, Shared and Pins
- [x] One list page (U1) for playlists, Favorites and Shared: image, kind, title, icon-only action group, stat cards, tracks. Phones: cards in a 3-wide grid (C1) or one sideways row (C2); try both, keep one. (Kept C2: one row scrolling sideways, like the other card rows.)
- [x] "Shared Link" is called "Shared" everywhere.
- [x] A Shared list is its own list: filled from Favorites, a playlist or one track when created, then it has its own title, image and tracks (add with ＋, remove from rows); no "Shared Favorites" origin label. It no longer follows its source. Shared lists appear in "Add to…" beside playlists.
- [x] Shared actions: Copy Link, Add Tracks, Extend, Edit (name, image, options), End Now; the same in the sidebar row's ⋮ and on right-click.
- [x] Shared image: by default the playlist's image, the Favorites heart tile, or for one track the artist's Browse image; a custom image per Shared list; the same image in the sidebar.
- [x] Stat cards replace "Ends i…": Tracks, Length, Ends In, Opens, Listeners, Listened, Hearts (Size and Plays for playlists and Favorites).
- [x] Copy Link on phones (K1) opens the system share sheet.
- [x] Guests: audio and cover answers cacheable for good (their URLs change when the track does), so browsers and Cloudflare keep them. Document the Cloudflare cache rule (README, Sharing over the internet). No rate limit for now. No ambience on shared pages.
- [x] Back link: "‹ Browse" moves into the header card's kind line ("‹ Browse · Artist"), so every list header starts at the same height and lines up with the Now Playing panel; only Browse groups have it (the rest are opened from the sidebar). Mock first.
- [x] Unresolved: the drop zone takes the size and place of the list header card (U1).
- [x] Stats › Shared on phones: cards instead of the cramped table (mock); stories about Shared lists (opens, listeners, hearts, a share that outlived its end).
- [x] Pins: on a computer a pin appears on a Browse card on hover, 34 px round (H1); pinned cards show a filled pin always (H2, also on phones, where long-press pins).

## 5b. After Phase 5
- [x] Write the Android user's states and transitions for the final design (install; player only; connecting to a server; signing in; turning sign-in on from the phone) and check they make sense with the owner. (`docs/android-states.md`, with three open questions.)

## 6. Header and Account
- [x] N1: today's bar plus, when sign-in is on, a divider and your picture at the right; its menu shows name and role, Account, Sign Out.
- [x] Picture: your initial on a colour by default; Settings › Account › Picture sets a photo any time.

## 7. Accounts with Their Own Data
- [x] Music files stay shared by all accounts (Jellyfin-style). Per account: playlists, Favorites, stats, pins, Shared lists, Looks and EQ profiles, display settings.
- [x] Every route takes the user from the session; data access filters by owner (additive owner fields; existing data goes to the first admin).
- [x] A check that signs in as two accounts and tries every route against the other's data (`backend/tests/accounts_check.py`, 28 checks). Display settings are per account on a shared browser (set aside and restored when another account signs in there; `app/accountPrefs.ts`).

## 8. Library Files
- [x] Folder import: Choose Folder button, dropping a whole folder on Import, subfolders included (a folder keeps its subfolders in the library; tagged files are ready at once, untagged ones go to Unresolved).
- [x] Jellyfin compatibility: complete tags (album artist, track number, a `cover.jpg` beside the files); artists also written as separate tag values, keeping the user's separator for display; pointing Ametone at an existing tagged folder reads it fully, subfolders included; a check against a real Jellyfin. No folder layout change. (Done: ARTISTS as separate values with TPE1/ARTIST kept as typed, album artist, track and disc from custom tags "Album Artist" / "Track" / "Disc", cover.jpg only in a track's own subfolder, never the flat top folder; `backend/tests/library_files_check.py`, 15 checks. Checked against Jellyfin 12.4 (container): separate artists, album artist, album, track numbers and covers all read; a joined artist string had made one artist "A|B", so the main artist tag now holds one value per artist and the typed form sits in DISPLAY ARTIST.)

## 9. Android Without a Server
- [x] Mockups first. (Skipped on the owner's word to build everything in one go; the screens follow the existing Library, Settings and sign-in looks.)
- [x] The app opens on its own library on the phone; folders are added from the phone and files stay where they are (optional copy per folder). Playback, tags, playlists, Favorites, pins and stats work without a server. (Native `AmetoneLibrary` plugin: folders by the system picker, read with Android's own tag reader, played in place through Capacitor's local server; the page's API calls answer from `api/local/` in IndexedDB. Tag edits stay in the app, the files are not rewritten.)
- [x] Connecting to a server is a choice in Settings and an invitation on the empty library, never the first screen. Features that need a server (effects, importing from links, Shared) say so instead of failing.

## 9b. Phone World and Server World (agreed 2026-12-04; picture in `.dev/big-picture.pdf`)
The Android app is in one of two worlds: a window onto a server, or its own phone library. They do not mix; the only bridge is importing files to the server while connected (until 9c).
- [x] No "Copy into the app": folders are read where they are.
- [x] Phone folders in the Library sidebar under a **Folders** heading, after the built-ins, with a folder icon. (Add Folder is the + on the heading; each folder opens its own list, Library › Folders, with Rescan in its bar.)
- [x] Untagged files (no title and artist) go to Unresolved, as on the server; fixing their tags moves them into Browse. (A folder's own list shows all its files.)
- [x] Tag and cover edits are written into the files (write access to the folder), in the form the server writes; renaming files stays off by default. (ametone-android `TagWriter.java`, jaudiotagger 3.0.1, minSdk 26; checked on a computer by `tools/TagWriterCheck/run.sh`, 25/25 for MP3, FLAC, M4A. A failed write keeps the edit in the app and says why; folders added by older builds are read-only until added again. Not testable on Waydroid: its storage service crashes on writes too.)
- [x] The phone world keeps its own data (playlists, Favorites, plays, stats, pins) inside the app (Q1 = a, owner 2026-12-04): Android's automatic backup on, plus Export / Import of a backup file in Settings. No `Music/Ametone` folder. (Backup rules take only the WebView's IndexedDB: no sign-in token, no offline audio past the 25 MB limit. Export is the system save dialog; Import replaces the data and reads the folders again, naming any the app may no longer read. Tested on Waydroid 2026-12-04; the file picker itself fails there, the restore was fed the file directly.)
- [x] Server away (was G): show the server's library from the app's memory, play what is kept on the phone, grey out the rest; plays, Favorites, playlist and tag edits wait and are sent on reconnect. Merge rules: listens add up (each has an id, a resend counts once); Favorites per track, latest change wins; playlists as steps (add, remove, move) applied to the server's current list, dropped with a notice if the list was deleted; tags per field, a field changed elsewhere meanwhile keeps the server's value and the phone says which edits were not applied. (Built 2026-12-04: `frontend/src/api/away/` for the app and the web client, `backend/ametone/merge.py`; queued track changes carry track_id, since numeric ids change when the server restarts. Checks: `backend/tests/offline_merge_check.py` 9/9, the web-client run away / queue / back. A new cover waits for the server; covers not cached show their icon.)
- [x] No effects on the phone (they need ffmpeg and a server's CPU). (The phone's editor is the Metadata tab alone, without Delete.)
- Waydroid note: Waydroid's storage service crashes when an ordinary app opens files picked through the folder picker (AppOps checkPackage), so phone folders can only be tested on a real phone.

## 9c. Phone Files to the Server: Upload Only (owner chose 2026-12-04; built 2026-12-04)
- [x] While the app is on a server, the phone's folders stay visible (the Folders group), read from the phone as in the phone library.
- [x] Each phone track has **Upload** (row menu, and for a whole folder in its header): the file goes to the server as is (`POST /library/import` or the upload route), where it becomes a normal server track (tagged files ready at once, the rest in the server's Unresolved). The phone file is never changed or moved.
- [x] No duplicates: the app remembers which phone file each uploaded track came from (server track_id -> phone file uri, kept in the app). Such a track counts as kept on this device and plays from the phone file; the offline engine never downloads a second copy of it. If the phone file is moved, changed or deleted, the link is dropped and the track behaves like any server track (an offline copy only if kept).
- [x] A phone track already uploaded shows as uploaded (no second Upload); matching by the link first, then by title, artist and length.
- Not built (owner's choice): placeholders of phone tracks inside server playlists ("Only on <phone>").
- As built: phone rows beside a server have negative ids, answered from the phone (`api/local` `phoneSide`); links in the phone document (`api/local/links.ts`), dropped by a rescan when the file is gone or its size changed (a tag edit written into it counts as a change); folder header: On the Server n / m and Upload Folder to Server. Tested with the app bundle and a stand-in folder plugin (10/10); a real phone still to check. Found on the way: the Android app never starts the offline engine, so on a server it keeps no offline copies; while the server is away only phone-linked tracks play there.

## 10. Plugins Outside the Core
- [x] A new `ametone-spotdl` plugin repository (Spotify links matched to audio from the user's other sources). (Published 2026-12-04 as `sadigaxund/ametone-spotdl`: track links only; details from Spotify's public page, audio from the other sources by closest length; tested end to end.)

## 11. Your Own Background Image and Colour Scheme (built 2026-12-04)
- [x] "Your Image" as one more card in the background picker: ~~stored per account on the server~~ (superseded 2026-12-04: kept on each device, see section 15), resized to the largest screen; Fit (Fill with a chosen focus point / Fit / Centre); Blur (made once, not live); a minimum dim measured from the image's brightness so light effects stay visible.
- [x] Readability band (W2, mock 13): dark behind the content, symmetric about the screen's centre (player included), image vivid at the sides. Controls: where the fade starts (distance from centre), how eased the fade is, corner radius (from a straight band to the oval of W2c). Auto: the darkness follows the actual content outlines (only behind the components), alone or combined with the band.
- [x] Colour scheme from the image: hue from the image, lightness and saturation fixed by us so contrast always holds (accent, text on accent, effects); surfaces stay dark; computed once per image; colourless images fall back to Rain Blue.
- [x] Decided as suggested: "From the Cover" keeps tinting the moving looks only; with Image the accent comes from the image (or Rain Blue).
- As built (the server route and its check were removed; the image is kept on the device, per account using it): page: `features/backdrop/ImageLayer.tsx`, `readability.ts` (a small distance-field canvas: band with start, ease, corners, darkness; Auto from the content's card boxes), `settings/ImageRows.tsx`. The card is named "Image" (the longer name was cut off). Image and settings are kept on the device like the rest of Display, per account using it; works in the phone library too.

## 12. Web Client Hosted Apart From the Server
- [x] A "client" build of the full web app (link import, effects, offline storage) that any static host can serve (Cloudflare Pages and the like): the server address on its sign-in page, sign-in by token like the Android app (no cookie across addresses), media key on audio and covers.
- [x] The server needs https for it (an https page cannot reach a plain http server); document it with the Cloudflare tunnel.
- [x] Offline copies belong to the client's address (the static site), not the server's; the desktop app and the server-served page stay as they are.

## 13. Review Round (2026-12-04)
- [x] Stats crashed on the new code (missing import). Breadcrumbs in every list header (Library › Browse › Artists, Library › Playlists, Library › Shared, Library · Built-in, Stats › Lists / Stories / Missing Metadata) with a line saying what a Stats list holds. Usernames (3-32 letters, digits, . _ -). Unresolved always in the sidebar. Picture: the picture is the button, pencil on hover, a pencil badge on phones (1C). Header bar tooltips only where there is hover. Demo tracks carry custom tags (Track, Mood, BPM, Key, Label).
- [x] Shared list header: option A (owner, 2026-12-04): drop the address line under the name; Copy Link stays in the bar and its tooltip shows the full address.

## 14. Queue for the Next Session (owner, 2026-12-04; nothing started)
In this order:
1. - [x] Publish `ametone-spotdl` to GitHub as `sadigaxund/ametone-spotdl`. Done 2026-12-04 (history squashed to one commit; no mention of other plugins).
2. - [x] Plugins the owner keeps private are never named or linked from this repo or the Android app. Done 2026-12-04 (only the old setting name `YTDLP_AUTO_UPDATE` stays, for compatibility).
3. - [x] Shared list header option A (13).
4. - [x] Q1: phone data inside the app with backup and Export / Import (9b).
5. - [x] Button labels optically centred (done for "Use Phone Library"; noted for my-you-eye): "Use Phone Library" (Settings › Library on a server) reads high, like "Date Added" and the avatar "S" did. The label is my-you-eye Button's own text: note it, and use the cap-trimmed span where the label is ours.
6. - [x] Phone library test findings (2026-12-04, Waydroid, folder `Music/Ametone Demo`): after Add Folder the tracks showed only after pressing Rescan (cause: the folder was already there, empty, from an older build, and picking it again was refused without a scan; now picking a known folder reads it again); tracks showed file names, 0:00 and "can't play this track" (Waydroid's storage service crashes on picked files, so tags and playback fail there; recheck on a real phone); folders show only in Settings (9b adds the sidebar group); no way to add a phone folder while on a server (by design until 9c).
7. - [x] 9b (2026-12-04). - [x] 9c, Upload only with the no-duplicate link (built 2026-12-04).
8. - [x] Phase 11 (own background image and colour scheme), built 2026-12-04.
- my-you-eye notes: keep collecting in `.dev/port/my-you-eye-notes.md`; all are filed together just before the release, then fixed in my-you-eye and the app's workarounds removed.
- Merge to main and release: later, on the owner's word.

## 15. Next Round (owner, 2026-12-04 night; mockups first, then build)
Done that night: Find inside the link field (F3 look, shown with text); Settings widths (Display one control width, Location as wide as Change Folder); dividers removed (storage meters, Background pictures, Background Sound mixes); Library Opens On lists the sidebar's places in sections; Reacts To Music follows beats (`features/backdrop/follower.ts`, check `frontend/tests/follower-check.mjs`); imports skip files already in the library (`backend/ametone/dupes.py`) and make no empty nested folders.
**Order from here (owner, 2026-12-04 night):** build 2-7 below; then the owner test-drives a new build and says whether the playback-halt bug is still there (investigate only then); then one test checklist of everything since the last release (v3.6.0): what to look for, on which device and which build, cross-checked with CHANGELOG and this plan, plus a reminder to go back through the chat for mid-work asks and long messages; then a backend audit with the owner (every cache, how files are stored and streamed: they could not follow the build pace); my-you-eye upstream notes and the release are dead last.
- Done that night too: a file opened in Import gets an id from its content (saving it again updates); Look for New Files skips exact copies; a source already kept as an original is copied from there instead of downloaded again (parts of one long video share one original and one download).
Agreed, to build in this order:
1. - [x] Image Adjust screen (owner: "ok"; built 2026-12-04, `settings/AdjustImage.tsx`, `backdrop/placement.ts`): Fit becomes Fill / Whole Image; Centre and the Focus sliders go; Adjust… opens the image full screen (settings out of the way, readability layer live): drag to move, wheel / pinch / slider to zoom (fill to 3x), Done, Reset.
2. - [x] Edit a library track in Import (owner: "ok", minimal; built 2026-12-04, `features/download/edit/editMode.ts`, `POST /library/{id}/edit-source`; the phone keeps the old editor until 4): Edit opens the Import tab with the track loaded from its archived original; no extra header; only New -> Cancel and Download -> Save Changes. Save Changes saves details and rebuilds only when an effect or the trim changed, always in place (never a sibling track). Trim works (rebuild with the new cut). No original: details only. Import's work in progress is set aside and comes back. The Library's own editor goes away (one editor everywhere).
3. - [x] Unresolved as a normal list (owner: "ok"; built 2026-12-04; several loose files dropped on Import also go straight to the library): header like Favorites (Library · Built-in), stat cards, no drop zone; one action, Look for New Files (discover). Filled by batch imports from Import (several files or a folder: tagged ready, the rest here) and discovered files.
4. - [x] Import everywhere, one working folder (built 2026-12-05; needs the owner's device checks) (owner, 2026-12-04 night, replaces the old 4 and 5; "implement, then we test"):
   - a. **One working folder** in client-only modes (desktop This Computer, Android phone-only), used exactly as picked (pick Music/Ametone -> Music/Ametone, never Ametone/Ametone; the desktop stops appending "Ametone"). Everything inside it is the library; files put there by hand are found by Look for New Files. No list of attached folders: Settings shows one folder with Change; the desktop attach-folders phase (old 5, mock https://claude.ai/artifact/VUn5Kcp9h447QjcvVfV653) is dropped.
   - b. **Android**: the phone library keeps one folder (write access). Phone-only: that folder is the whole library (no Folders group). With a server: it shows as one sidebar entry, **On This Phone**, playing from the phone; its tracks can be played, favourited, edited (details into the file), uploaded; anything that needs the server is offered with an upload in front: **Upload and Add to <playlist>**, **Upload and Share** (one upload, then the server track; the phone keeps playing its own file). Playlists and Shared lists only ever hold server tracks.
   - c. **Import** copies into the library: server modes upload; phone-only copies into the working folder (tags written). One file opens the editor (no effects without a server); a folder or several files go through a **review step** (files found grouped by subfolder, all ticked; Ready / Needs Details; Already in Library unticked; total count and size; Import N). Untagged ones land in Unresolved.
   - d. **Delete After Import** switch in Import's footer between Advanced and Cancel, off by default: Android asks once per batch (system dialog), the desktop app deletes directly, hidden in a plain browser. A file is deleted only after its copy is confirmed, never one inside the library folder.
   - e. **This Phone** source on Android: all audio on the phone (READ_MEDIA_AUDIO, asked on the chip "Allow Access to Music"), searched like YouTube results; no Plugins section.
   - f. The Import tab comes back in the Android app (sources from plugins stay hidden there: store rule).
5. - [-] Dropped (owner, 2026-12-04): desktop attached folders; replaced by 4a.
6. - [x] Per-link background (owner, 2026-12-04; built that night, `features/share/ShareBackground.tsx`, `features/guest/background.ts`, `PUT /shares/{token}/background`): the Share dialog (making a link) and Edit (an existing one) get two choices: Background (a look, or a picture for that link, with its accent from the picture) and nothing else. No Background Sound on links (owner, 2026-12-04; superseded the Off-or-one-mix choice). Guests see exactly that; today they get the default Fog. The picture is the link's own (kept with the share, served under /share/<token>/, like its cover), not the owner's account image.
- Done 2026-12-04: the background image moved off the account onto each device (owner: device look stays off the account; everything else on the account is library or identity data); the drop sound also plays for each kept track as it arrives (not for automatic copies).
7. - [x] Custom accent (owner, 2026-12-04; built, `features/backdrop/accent.ts`, `settings/AccentRows.tsx`): Accent becomes its own Display row for every background: Rain Blue, From the Image (only with the image look), Custom (a hue slider; lightness and strength stay ours so text on the accent always reads). Device setting.
- Offered, owner to say: upgrade my-you-eye 2026.11.6 -> 2026.12.1 (adds ChoiceCard, LevelMeter, FieldTrigger, MediaRow subtitleLeading: our stand-ins can go; pixel-same check required).
- The owner's real library has nested Ametone/Ametone copies from before the duplicate check: theirs to delete (offer to list them).
- Apps: the Android APK on Waydroid was rebuilt at 9ca7b91 (2026-12-04 evening); everything since needs another rebuild. The desktop app runs from the repo: quit and reopen it.

## 15.7 Phone and Server, Settings on Phones (owner, 2026-12-06; built that day)
- [x] Settings rows on phones: layout A (mock https://claude.ai/artifact/QaHVnuKcJ9h2GuBDHwc1vE): under 36rem a short control (switch, menu, number, buttons, a chooser marked `data-short`) sits at the right end of the name's line; choosers, sliders and text fields take a full-width line under the description. Desktop unchanged.
- [x] Background Sound box: one column, names left, controls flush right; Volume and Play the same width. No play button beside Download Finished Sound (choosing Tap plays it). Storage's Clear on the title line. One Offline Quality for everything kept (no per-item choice).
- [x] (i) hints open on a tap on touch screens and never toggle the switch they label. Inter and Outfit ship with the app (no Google Fonts).
- [x] Where the music is on the device (phone library, desktop app on its own folder): no offline marks, no Keep Offline, no automatic copies.
- [x] Remote `/config` waits for the first look at the owner; the page asks again until it is reached (Compact showed as missing in the desktop app).
- [x] Two places music lives on the phone, never both for one track: the **Music Folder** (yours, real files; a server track linked to a file there plays from it, mark: a phone, "In your Music Folder") and **offline copies** (the app's, Kept Offline and Automatic Copies). Nothing from the server goes into the folder unless asked (Save to Music Folder). A folder is optional.
- [x] On This Phone beside a server: files not on the server carry a crossed-out cloud ("Only on this phone"); the filter popover has "Only not on the server" (chip "Not on the server"). No wizard: Upload Folder to Server sends only the missing ones.
- [x] Uploads carry their phone playlists and Favorites (`features/library/carryLists.ts`), for the signed-in account: playlists matched by name (made when missing), tracks only added, never removed or reordered; Favorites only added.
- [x] Save to Music Folder (`features/library/saveToFolder.ts`, native `downloadInto`): a track's menu and a list header button, in the Android app on a server. Shows count and size first, asks for the folder when none is chosen, skips what is there, downloads the server's original with the library's details written in, links it (plays from the folder, offline copies of it go).

## 15.8 Phone Fixes, Backdrops That Dance, Logo and Player (owner, 2026-12-06; build in this order)
Mock (all decided items): https://claude.ai/artifact/UpxUCezWZ8enCV9farUxzM (source kept in `.dev/mocks/backdrop-mock.html`).
- [x] Android: headphone Play after a long pause was lost (Android froze the app). The playback service stays in the foreground for 30 min while paused; Close in the shade's player while paused; swiping the app out of recents stops playback; a headset press before anything played leaves no notification (ametone-android fab5142, 4fe6921).
- [x] Background Sound box: the Play chooser at its natural width ("All in Turn" in full), the Volume slider as wide as it. Only on a phone too narrow even then: "In Turn".
- [x] Every menu (OptionSelect, PickerField/GroupedPicker, Selects) exactly as wide as its longest option (stacked invisible copies of the labels in one grid cell): no off-centre gap, no width change on pick, right edges aligned.
- [x] Interface Size hidden on phones (the Android app, or touch with a narrow window); Auto applies; its divider goes with the row. Desktop and tablets keep it.
- [x] Sidebar "› Browse" toggle: chevron and text lined up, text at the sidebar's label size (CSS workaround naming the upstream issue, my-you-eye note). Measure on Waydroid first.
- [x] Offline copies in the Android app: the offline engine runs in the app, stored copies play without a service worker, Storage & Offline and Keep Offline come back. Automatic copies never go into the Music Folder; folder-linked tracks are skipped.
- [x] Browse row and grid (`BrowseGrid.tsx`): one container that only changes its layout (no rebuilt cards, so covers never blink); the cards glide (0.22 s, FLIP) to their places, the list below follows the height; when all cards fit in one row, both modes have the same positions and height. Off under Reduce Motion.
- [x] Music reactions for phone files: the phone works out the envelope of its own files once and keeps it (today only server tracks react).
- [x] Music analysis (server, and the phone for its files), replacing the 3-band envelope: 9 bands at 30 per second, hit times per band (kicks / lows, snares / mids, hats / highs), tempo and beat grid; for Bars and True Shape a 48-point spectrum. Levels as in the mock: each band between a running floor (follows quiet over ~3 s, drops at once) and its peak (forgets over ~4 s), quick up, falls of ~0.1 s for lows and ~0.18 s for mids; hits are jolts that fade in 0.12 to 0.25 s; slow motion steps with the tempo.
- [x] Backdrop looks, as in the mock:
  - ~~Fog: Wander only~~ Superseded 2026-12-06: Fog is the original flowing mist; the wandering lights (clouds roaming at their own speeds, bloom on hits, Count 3 or 6) are the separate Fireflies look.
  - Aurora: the 3D Night Sky only (WebGL, curtains at different distances, fading upwards, brighter along folds; lows light the feet, low-mids raise the curtains, high-mids swing the folds, highs shimmer, the snare sends a pulse along them; each kick sends a soft burst of light from the middle out to both sides that swells in, travels, widens and fades over about a second, brighter with stronger bass, instead of the whole foot flashing). Settings: Curtains (1-6), Position, Spread. Check the speed on Waydroid and a phone first; draw at half size if needed. Low, High Sky and Overhead are dropped.
  - Beams (named Motes until 2026-12-06): as in the mock: beams (1-3) and dust; each kick throws a burst of bigger sparkles (more with stronger bass), hats small ones; the mids stir the dust, lows and kicks speed it up, loudness sets how far down the light reaches, lows widen the beams both ways, the beams sway once per 16 beats.
  - Waves: six choices: Eased (each line a band on a spring, kicked by its hits), Ridgeline (live bottom ridge, copies gliding up 12 times a second), Swell, Ridgeline True Shape, True Shape Mirrored, Ridgeline Mirrored. Lines 6-24, full screen.
  - Bars (new): along the bottom, lows left, highs right, colour by height; Mirrored (highs meet in the middle); one shared decibel scale (loudest bar, rises in 0.05 s, falls over 3 s), +3 dB per octave, 50 dB window, soft top (never flat boxes). Settings: Count (16-96), Height, Reaction. On phones they sit behind the floating player.
  - Settings › Display: each look's own Amount (curtains, clouds, beams, lines, bars) and Reaction strength.
- [x] Phone player as a floating island Built as mock D (owner, 2026-12-06): 56 px rounded rectangle (16 px corners), 0.5rem from the sides and above the gesture bar, the cover inset 6 px with 10 px corners, the progress sweep, Play / Pause as the icon alone; solid where the browser has no blur. (rounded card with a gap all round, see-through so Bars show behind it): mock the full redesign first (gesture bar spacing, bottom space of lists, opening the full player).
- [x] One Colour setting (Rain Blue, From the Image, From the Cover, Custom) drives the accent, the logo and the backdrop colours; the separate backdrop "Colours" row goes (Display and the Share background).
- [x] Logo: its gradient turns with the colour (both stops keep their lightness and their 44° step; at Rain Blue it is today's logo); also the browser tab icon and the desktop window icon. Android: a themed (one-colour) launcher icon; the normal launcher icon stays Rain Blue.
- [x] Logo as Now Playing: its bars move while music (following lows, mids, highs) or Background Sound (a slow sway) plays; a tap pauses everything playing and the next tap resumes the same; paused by the logo it shows three dots; nothing playing: today's still bars. The state is read from the player and Background Sound stores, never tracked by events.
- [x] Server editor: the Cloudflare Access row titled "Cloudflare Access (Optional)", its meaning behind an (i).
- [x] Sign-in by pairing: a QR code or short code shown on a signed-in device connects a phone (later: sign-in through an existing login service, then OIDC).
- [x] Dropped (owner, 2026-12-10: the note stays in `.dev/port/my-you-eye-notes.md`; a label that looks off gets fixed where it is). Was: font-independent vertical centring of labels in buttons, menus, chips and toggles (`text-box: trim-both cap alphabetic`), with a my-you-eye note. Tried 2026-12-06 and not shipped: the library's labels sit straight in flex boxes, which `text-box` cannot trim from the app, and with Inter the capitals are already within 0.4 px of centre (measured at 4x). The library note says how it would work there; open until the owner decides.
- Dropped: a Drive / Gmail backup (Android's own backup covers the phone library).

## 16. Version Compatibility Between App and Server (proposed 2026-12-06; points 1-2 built 2026-12-08 as SRV-34, in a changed form: a whole-number `api` and `features` in `/config`, and a banner saying which side needs the update. Points 3 and 4 are not built.)
Today nothing compares versions (they are only shown), so a newer app against an older server (or the reverse) can lose data: e.g. a 3.6.0 server rewrites a track's details from its own field list and drops a subtitle a newer side wrote. Proposal (owner to approve before building):
1. A compatibility number apart from the release version: `/config` reports `api` and `min_client_api`; each client (Android app, web client, desktop backend in remote mode) has its own `api` and `min_server_api`. It goes up only when a request or stored format changes incompatibly; additive changes are `features` (`["pins", "shares", "pair"]`) the client checks to hide what is missing. Patch releases never block each other.
2. Mismatch: reading and playing work, every write is refused with a banner ("This server is older than the app (3.6.0 vs 3.7.0). Update the server to make changes." / "Update the app."); the desktop backend in remote mode refuses to forward writes. A server without `api` in `/config` counts as too old.
3. A format stamp on the library (`.ametone/format.json`): a server that finds a newer format than it knows starts read-only; an older one is upgraded and restamped.
4. Between releases the branch carries a `.devN` version so its builds never claim to be the last release.

## 17. Queue (owner, 2026-12-06 night; build in this order when the owner says go)
1. [x] (2026-12-07) The Import preview drives the logo and the backdrop: the preview stays its own (no queue, no stats, the player bar keeps the paused library track), but the logo shows bars while it plays and a tap pauses it (today it shows "Resume" and a tap resumes the library track; with the player closed a tap goes to the Library while the preview plays on), and the backdrop reacts to it, measured live from the preview's audio engine.
2. [x] (2026-12-07) Archive plugins, each its own repo (owner: no licence handling in Ametone's code; which plugins to install is the user's call; only the openly licensed one comes preinstalled): ametone-archive (openly licensed, preinstalled), ametone-livemusic (the Live Music Archive: concerts by taping-friendly bands, public repo; searches creator and title only, sorted by downloads, and takes each song's best public file, stream-only shows left out). Plugins the owner keeps private are never named here.
3. [x] (2026-12-07) Phone analysis of long tracks in pieces (a few minutes at a time, stitched), so tracks over 15 minutes / 30 MB react to the music too, without the memory spike that got the app killed.
4. [x] (2026-12-07) Desktop Import: dropping files anywhere on the page, not only on the drop area.
5. [x] (2026-12-07, Waydroid: a new phone track's analysis held the page ~80 ms on a desktop CPU, several times that on a phone: the decoded audio was turned into numbers (base64 pieces) or mixed to mono on the page; both moved into the analysis worker, after which switches showed no long tasks; with a cached analysis there were none before either. Server tracks fetch their analysis and showed none in a browser.) The track-switch freeze (owner, 2026-12-07: measure on Waydroid) (owner: the whole app pauses about a second on every track switch, even local tracks with animations off): not reproduced in a desktop browser; find where it happens (device, server or phone library) and measure there (long-task observer over CDP while skipping).
6. [x] (2026-12-07) Several server addresses in the Android app (owner, 2026-12-07): today the app keeps the one address it signed in or paired at; give it a list like the desktop's Servers (home address and public one, tried from the top, each with its own Access token, one sign-in for all), shown in Settings › Library beside a server.

7. [x] (2026-12-07) Covers stored once (owner, 2026-12-07): each file keeps its embedded cover (other players read it), but Ametone's own copies are per track today: the sized copies on the cache SSD (`covers.py`, up to four sizes per track) and the copies browsers and the phone keep per track address. Content-address them: the image's hash names one set of sized copies, tracks point at it, and `/library` gives each track its cover hash so a cover's address (and the browser's and offline copies) is shared by every track using the same picture.
8. [x] (2026-12-07) Tag Separator for the whole library (owner, 2026-12-07; owner said go): one setting on the server (Settings › Library, also in Import's Advanced), `;` by default; changing it offers Rewrite All Files (confirm with the count; HDD busy a while), asked once when the field is left, with Not Now. Each track remembers the separator it was saved with until rewritten. Done already: fields split on the separator (not commas), values read back split on the track's own one, `;` default kept on the device.

## Order of work after 2026-12-07 (owner agreed)
Design, taste and critical code (sign-in, plugin API, playback/sync, bug diagnosis, mockups) by the main session; long mechanical work by Sonnet workers, every diff checked against docs/spec before commit.
1. Three small fixes from the audit first (details in local notes).
2. Section 18 (plugin `cover()`, then the renames).
3. Investigations: Android Back desync, lost smart playlists, slow SSD tail, Settings first-start flash.
4. Features: roles (20), Trash and extra headers (24), setup code, plugin updates view (mockups), plugin-only server, storage names and automatic hot copies, multi-value tags, Account devices list, Tap on Save to This Phone, upload limit and chunked uploads (21-22).
5. Section 23 fixes and the guard tests.
6. The rest of section 19, in batches.
7. README: every mode of operation; CHANGELOG; one release at the very end.

Status 2026-12-07 (late):
- [x] 1. The three small fixes.
- [x] 2. Section 18 (covers from plugins; the renames).
- [x] 3. Investigations, all fixed: Android Back (a new device id after Android restarted the page; Back now goes through the screens and backgrounds the app), lost smart playlists (the start-up clean-up deleted every playlist without listed tracks), slow SSD tail (time measured from load, not Play; unknown sources counted as SSD), Settings first-start flash (Settings drew before the server's config, with fewer header tabs).
- [x] 4. Features: roles, Trash, extra headers (tested through a header-checking proxy on Waydroid), setup code, upload limit and pieces, storage names and automatic hot copies, multi-value tags, Comment/Source, Account devices list, Tap on Save to This Phone, once links at first play, a deleted user's links, playback per account, Android Back, Stats line.
  Done 2026-12-08: processing-only server (one Server part, "Processing only" line; the app keeps its library, Import on the server, saves into the Music Folder; tested on Waydroid with the Internet Archive plugin). The app shows plugin sources (owner, 2026-12-08: IMP-52, next-round-design.md).
  Done 2026-12-08: plugin updates (A / A1; plugin_updates.py, pinned plugins, Update per plugin; "Update Plugins on Start" removed).
  Picked 2026-12-08 (mock https://claude.ai/artifact/KukJ28hGFCwqhc93gtH7CM revision 2): plugin updates = A on the computer, phone rows A1 (switch on the name line, Update / Remove on their own line underneath). A server without a library = one Server section (the same addresses, extra headers and sign-in rows as today; a line at the top says Processing only or Library); never two servers at once. Queued after the owner's bug round.
  Done 2026-12-08 (PHN-27; tested on Waydroid): a Trash on the phone too. Deleting a Music Folder track moves the file into a hidden `.trash` folder inside the Music Folder for 30 days (other players stop seeing it); Restore moves it back; the Trash screen lists phone and server tracks together, each marked where it lives. Today a phone delete is final.
  Done 2026-12-08 (3.12.0): first-start setup, mock A (one card; Continue without accounts; AMETONE_AUTH=off).
  Done 2026-12-08 (checked: a server on its setup card or sign-in gets only /config): the page draws nothing but the background until /config answers, and the offline planner starts only on a library you may use (today the Library screen and the planner send requests to a server still on its setup card or sign-in page, refused with 403/401).
  Done 2026-12-09 (PLY-41, option C; crossfade-check.mjs passes in Chromium and Firefox; Samsung locked screen still for the owner): Crossfade (Settings › Playback, a new section: Off or 1-12 s). Scheduled on the audio engine's clock (start the next track and both fades in one go), only while it is known to keep running (on screen; Chromium/Android after a Samsung screen-off test); anything else falls back to today's cut. Off = playback exactly as now (no audio engine). Automatic checks in Chromium and Firefox like the click probe; manual: Samsung locked, iPhone if used. Mockup of the Playback section first.
  Done 2026-12-08 (measured equal, 82-334 px): on a computer, the Library list header and the empty now-playing card beside it are the same height.
  Done 2026-12-08 (PHN-28; Waydroid: AAC and AMR named .mp3, a file without extension): phone import tells the file's kind from its first bytes, not its name (a .mp3 that is really AAC/Opus/AMR, or no extension, failed with "No audio header found" on the Honor 400 Pro); a kind the tag writer cannot handle still imports, its details kept in the app instead of the file.
  Done 2026-12-08 (PLY-39; checked in Chromium: the next two stored at the first play): play-ahead copies: the next 2 in the real play order (queue first, then the shuffled or list order) and the last 2 played, kept in the offline storage, so track changes and address switches never pause. Must never cause a stall itself: low priority, paused while a track loads (like the offline engine), small, Wi-Fi rule respected.
  Done 2026-12-08 (PHN-29; Waydroid: a voice note only under All Audio, pictures as rows appear): This Phone search: by default what Android marks as music, minus recordings (IS_MUSIC, IS_RECORDING on Android 12+), no folder rules; a "Music · All Audio" switch shows everything. Thumbnails per result, looked up lazily as rows scroll into view.
  Done 2026-12-09 (LIB-49 to LIB-52, IMP-58; checked in Chromium: Trash, Shared list, Up Next, a touch drag picking 4 then 2 without scrolling; Waydroid for This Phone and the folder question): multi-select (mock https://claude.ai/artifact/K3zMtUGhxJXGb8fiQBxG1Y), decided: ⋮ and right-click stay for one track; selecting starts with a long-press (+ drag for a range) on a phone, a hover checkbox / Shift-click range / Ctrl-click on a computer (no Shift-hold reveal); while selecting, a tap on a row toggles it instead of playing. S1: the top bar becomes the selection bar (count, the main actions as icons, ⋮ for the rest, ×). Rows do not move: like Add Tracks, a selected row is tinted and its right end (length, heart, ⋮) becomes a tick; a playlist's drag handle stays where it is, inactive while selecting. Every track list gets it (Library lists, Unresolved, This Phone search, Up Next, a Shared list's tracks, the Trash). Import: several picked in This Phone search → Add as They Are or Review One by One (a queue in Import's editor: "Reviewing 2 of 5", Skip, Save). Unresolved uses the same S1 bar (actions: Add as They Are, Review One by One, Fill In From File Names). A new Music Folder's scan asks in place, once: Add All to Library / Review Them First (no title/artist split, no setting). "Save and Next", "Save to Library", "Save Changes" and "Save metadata" all become "Save". Browse: each tag group (Albums, Artists, Genres, Years) ends with a built-in card for tracks without that tag (No Artist, No Album, No Genre, No Year), shown only when there are some.
  Done 2026-12-09 (BDP-02; owner: Ripples back as its own switch, Steady only; fits at 1300 and 380 px in both): "+ Ripples" (the rain chooser) does not fit on a computer; make it fit in Settings › Display and the Share dialog alike.
  Done 2026-12-08 (checked: a title edit kept the stored copy, no new download): offline copies named by the audio version (`audio_at`, as Compact copies and envelopes), so a tag edit no longer downloads a kept track again; a new cut or effects still do. The copy's own embedded tags may then be older than the library's; nothing reads them (the app's private storage).
  Done 2026-12-08: the Android app's Import matches the computer: the Search card above Files.
  Done 2026-12-09 (guard backend/tests/lows_check.py; new settings: AMETONE_API_DOCS): the open low / info items of the private security audit list (they may add or change settings that step then covers). Left for the packaging step: release APK build and Gradle verification, Electron fuses, plugin install hashes. Left for the docs step: purging shared audio at the edge, backup and restore, the Cloudflare tunnel notes.
  Done 2026-12-09 (SRV-34; api 1, snapshot of 132 routes): client/server compatibility. `/config` carries `api` (a whole number, raised only by a change that breaks older clients) and a feature list; each client (the Android app's built-in page, the desktop relay) knows the lowest and highest `api` it works with and says "This server needs an update for this app" / "Update the app to use this server"; features missing on the server are hidden, not 404s. Kept up by a check, not memory: `backend/tests/api_compat_check.py` compares the live OpenAPI outline with `backend/tests/api_snapshot.json` (additions rewrite the snapshot in the same commit; removed or renamed routes/fields or a field made required fail unless `api` was raised); it is a release step; AGENTS.md gets the rule (what counts as breaking, incl. a changed meaning the check cannot see) and the spec a SRV rule, both written with the code.
  Done 2026-12-09 (SRV-35; packaging: tarball, AppImage and a Flatpak bundle built by .github/workflows/desktop.yml and attached to each release with docker-compose.yml; Flathub and AUR not for now, owner 2026-12-09): declarative setup (the admin account from AMETONE_ADMIN_USER + a password file; extra headers per address for a server on another server's library); desktop packaging: Flatpak on Flathub (GNOME Software, KDE Discover), AppImage, AUR (no apt/dnf repositories).
  Done 2026-12-09 (#172 ActionBar in-flow, #173 Input addon, #174 MediaRow selection mode, #175 selection bar; everything older was filed already): file every my-you-eye gap gathered in .dev/port/my-you-eye-notes.md (and the ActionBar one) as issues.
  Release steps include `python backend/tests/api_compat_check.py` (SRV-34; it must pass).
  Release (owner, 2026-12-08): none until the owner says, after the whole queue. Versions switch to calendar versions YYYY.M.N (owner, 2026-12-08: 2026.12.0, 2026.12.1, 2027.1.0; no leading zero, npm needs that): the first is that release; the CHANGELOG notes the switch; check the Android build number keeps rising.
  Done 2026-12-09 (14 pages + Writing a Plugin; README thin; wiki.yml copies the guide at each release; the README no longer names a non-open plugin): docs/guide/ one page per setup (server; processing-only server; API only; desktop on its own folder; desktop on a server; Android alone; Android + server; Android + processing server; behind Cloudflare; environment-only setup), each with its working compose file / Nix install; copied to the GitHub wiki at each release; README reworked thin (what it is, quick start, a table of setups linking the pages); move to the wiki whatever README would otherwise shorten.
  Also in the docs step (owner, 2026-12-08): a guide page "Writing a Plugin" (the plugin API from sources.py's docstring, packaging with the `ametone.sources` entry point, installing from a name or link, releases/tags so updates show), pointing to ametone-archive as the worked example. Only ametone-archive and ametone-livemusic are named anywhere (livemusic added by the owner 2026-12-09); the private ones are never named.
- [x] 5. Section 23 fixes; guard tests being written (frontend/tests).
- [x] 6. Section 19: every high and medium item fixed (list in the local notes); lows and infos left for later.
- [x] 7. README (Ways to run it), CHANGELOG, AGENTS.md. Release: after the two picks above are built.

## 18. Queue (owner, 2026-12-07; start after compaction)
1. [x] (2026-12-07) Covers come from the plugins: source plugin API gains an optional `cover(url) -> bytes | None` (beside `artist_image`); the core stops downloading `info()["thumbnail"]` itself (downloader.py `urlopen`, which broke "the core fetches nothing from the internet"); a plugin without `cover()` gives no cover from the link (one can still be set). Added to ametone-archive 1.2.0, ametone-livemusic 1.1.0, ametone-spotdl 1.1.0 and the owner's other plugins in their own repos. Check: `backend/tests/quick_fixes_check.py`.
2. [x] (2026-12-07, 05e7d49) Old YouTube-era names in the core: `downloader.py` -> `render.py`, `download_youtube_audio` -> `render_track`, `youtube_thumbnail_data` -> `source_cover`, the "YouTube" comments, app.py's "High-quality YouTube Audio Downloader". The sidecar key `youtube_id` stays (in every saved track; documented as kept for compatibility).

## 19. Security audit (owner, 2026-12-07; queued)
Findings from the owner's audit kit are kept out of this public repo until fixed (local notes). Fix when the owner says, each fix with a check that reproduces the problem first; then the remaining audit batches.

## 20. Roles: Admin, Editor, Listener (owner, 2026-12-07; queued)
The library stays shared (everyone sees every track, no duplication); roles decide who may change it.
- Admin: as now (settings, plugins, users, server).
- Editor: today's member rights: edit tags, import, reprocess, batch edit, delete.
- Listener: play, own playlists, Favorites, pins, stats, Looks/EQ, share links; no tag edits, import, reprocess, batch edit or delete.
- Existing members become Editors (nothing changes for them); the role is picked when creating a user, new accounts default to Listener; an admin can change it later (Settings › Users).
- Server checks per route (not only hidden buttons); the client hides what the role cannot do.
- Offered, not decided: a Trash (deleted tracks kept 30 days, restorable).

## 21. Owner items (2026-12-07; queued)
Decisions:
- First admin needs a one-time setup code printed in the server log at first start (the desktop app skips it); the home-only rule stays as a second layer.
- Largest Upload setting (default 4 GB) and a refusal when the disk would fall under ~2 GB free; chunked uploads so files over Cloudflare's 100 MB request limit go through the tunnel.
- Plugin updates like TrueNAS apps: installed version, newest release, changelog link, Update button; installs pinned to releases, checked on start, never installed by themselves. Mockups first.
- Deleting a user deletes their share links.
- Shared playback per account (privacy, no syncing by mistake).
- "Once" share links are claimed at the first play, not the first open (chat apps' link previews open it first).
- Release APK (signed) later: changing the signing key needs one uninstall (app data lost; music files stay); owner fine with rebuilding.
Investigate / decide:
- Android Back: the app closes, audio stops, and on reopening the player shows "another device" with this device's own name playing (likely a new device id after the page reloads). Reproduce on Waydroid.
- Storage names by role, not disk type: Library, Cache, This Device (paths only in Settings, admins only), Stats "Where the plays come from" too. A "One Drive" switch: no hot copies when library and cache share a drive (the cache itself stays: index, work files, preview).
- Tag separator in the files: native multi-value tags (ID3v2.4, Vorbis) so files need no separator (recommended), or a marker tag. Comment carries "Source: <url> | Processing: ..." and nothing reads it; keep the source URL in one tag only.
- Tap sound when Save to This Phone finishes (as for Import saves and kept offline copies; silent while music plays).
- Two smart playlists (rule: Reference contains a value), with covers and pins, were gone the next day while track cover edits were kept. Find why.
- Settings on the first start shows the side list for a moment, breaking the layout, then corrects itself.
- Plugin-only server: a server without a library (exists as browser-download mode) used by the app as a processor: search and render there, save into the phone's Music Folder, edit later by a round trip. Design with mockups.
- Docs: one behaviour spec (docs/spec/, a rule id per behaviour, conflicts listed for the owner), AGENTS.md rule to read and keep it, guard tests for the rules the owner picks.

## 22. Owner decisions (2026-12-07, after the spec)
- Plugin updates (TrueNAS-like): mockups first.
- Android Back: moves back through the app's screens; on the start view set by Library Opens On, the next Back leaves the app and the music keeps playing (fix the stop and the "other device with my name" desync). No new setting.
- Settings › Account: the activity list moves to the bottom, and its entries stop looking like setting rows: mock A chosen (plain list under "Signed-In Devices", icon, name, last used, sign-out icon; "Sign Out All Other Devices" on the heading row), https://claude.ai/artifact/KskkSjpDYWd9vSccd754C3.
- Storage names by role: Library, Cache, This Device. No "One Drive" switch: hot copies turn off by themselves when the cache folder is on the same drive as the library (same filesystem), and Settings says why; two drives keep the Hot Copies size setting.
- Tags: artists and genres written as native multi-value tags (ID3v2.4 frames with several values, repeated Vorbis fields), readable by Jellyfin, Navidrome, Picard, foobar; the separator stays only for typing and showing. Older files are read as before.
- Comment / Source: the source address in one tag (Source); Comment keeps only the effects summary or goes.
- Tap sound when Save to This Phone finishes.
- Plugin-only server: the app uses a library-less server as a processor without confusing it with a library server; README explains every mode of operation at the end of this round.
- Guard tests: PLY-16 swipe to close, PLY-15 player closes when the list ends, IMP-40 trimmed edit keeps its cut, LIB-21 newest edits first.
- Stats › Storage and Speed: the line after "Where plays came from" (plays, HDD wake-ups) is cut off on a phone; it wraps instead (never cut). The SSD's slowest 5% to first sound reaches ~10 s on the owner's server: find why (a hot copy being made on that play, or counted under the wrong source).
- Hot copies stay on two-drive servers (they kept 40% of plays off the HDD in the owner's first days).
- docs/spec conflicts C-01 to C-18: all as recommended; unresolved answers kept as the owner's preferences.

## 23. Fixes from the code check against the spec (2026-12-07; queued)
Code:
- LIB-08: right-click and long-press menus on sidebar entries (playlists, pinned, built-ins), like track rows.
- LIB-10: a Folders heading for On This Phone in the phone's sidebar.
- LIB-31: track menu items in Title Case (Keep Offline, Stop Keeping Offline, Save File).
- SET-18: one name, "Look for New Files", in Settings (now "Find New Files" / "Scan") and in Unresolved.
- SET-15 / SET-02: Server Addresses description without "at home", short enough for one line on a computer.
- SRV-06: share, playlist and user pictures written through the batched library writes like the JSON files.
- SRV-28: a lock so two backends never own one library folder at once.
- PHN-05: phone tracks with no duration in their tags get it measured from the audio (not 0:00).
- DSK-07: the desktop app reloads when it finds its backend down, instead of only an error box.
- SHR-14: the Share dialog's display preview offers Phone and Computer.
- IMP-27: the old reprocess path drops single-pass loudnorm (done with the reprocess fix in section 19).
- VIS-04: preview/player.ts and player/playback.ts back under 250 lines; VIS-03: one stand-in header wording.
- Hot copies turn off by themselves when the cache is on the library's drive (locked, owner 2026-12-07).
Repo hygiene: the click-track probe and the desktop offline check live outside the repo; bring them into frontend/tests so the guards are reproducible.

## 24. Trash and extra headers (owner, 2026-12-07; queued)
Trash:
- At the very bottom of the sidebar, below everything, always shown (no jump when it empties).
- Deleting a track moves it to Trash: hidden everywhere (Browse, playlists, smart playlists, share links, search); its playlist positions and share memberships are remembered; its audio file moves into `.ametone/trash/` so other players scanning the folder stop showing it.
- Restore puts the file back and the track back in Browse, in the same playlists at the same positions and in its shares; plays and Favorite kept.
- After 30 days, or Empty Trash, it is deleted for good (file, original, playlist places, share places).
- With roles (section 20): Editors' deletes go to Trash and Editors can restore; only an Admin empties it. The phone's own library keeps Android's delete.
Extra headers (mock A, https://claude.ai/artifact/FRkfs9SGVssYVFE2eJsURw):
- Each server address has an optional "Extra Headers" list (name, value), sent with every request to that address only; a "Cloudflare Access" chip fills in CF-Access-Client-Id and CF-Access-Client-Secret.
- Android: added natively to every request to that address (page data, audio, covers). Desktop: the backend sends them; its Cloudflare fields become this list and saved tokens move over.
- The app's first connect screen has the list folded under "Extra Headers", closed by default. Values stay on the device, shown as dots after saving.

## 25. Layout fixes (owner, 2026-12-09; mockups first where the layout changes)

- [x] Import's source chooser: names whole, scrolls sideways with faded edges (done 547a7bb, IMP-60; reaches servers with the next release).
- [x] Settings › Plugins: a row's badges wrap onto a second line; keep them on the name's line.
- [x] Settings › Account: "Sign Out All Other Devices" does not fit its button (owner 2026-12-07 already asked: on the "Signed-In Devices" heading's row).
- [x] Settings › Account: the Signed-In Devices list is too narrow, device names are cut short.
- [x] Rename the "Download" button to "Import".
- [x] Tag Separator field: far longer than a separator needs; shorter, on its label's row.
- [x] Preview Cache Size, Largest Upload, Library Write Delay: their inputs drop under the label; keep them beside it.
- [x] Phone: "Signed In As" and "<name> <role> Sign Out" do not fit one row; redesign. (D2, S1 with the picture merged, P1: owner 2026-12-09, mock https://claude.ai/artifact/FjHriKGgrkArC6H1KoBpYE)

## 26. Shared links in the apps (owner, 2026-12-09; queued, mockups first, do not start before the owner says)

- [x] Mockups (https://claude.ai/artifact/QmQVZymgjMNeRK9biMQoeE). Owner picked 2026-12-09: G1 (the guest page opens in the Library like any list, "Shared with You · <server>", Save in the button row beside Play), W1 (Shared with Me is its own sidebar group under Shared; an ended link greys out as Ended with ×), A1 (a strip across the top of the web page: Ametone, Open, × hides it for the visit).
- [x] A. (web page done 2026-12-09, SHR-27; Android side below) "Open in the App" on the shared page: Android browsers only, always shown there (a page cannot tell whether the app is installed: servers have their own addresses); an Android intent link that opens Ametone, else falls back to its Google Play page. Not on computers or iPhones.
- [x] (2026-12-09, ametone-android 772fc0d; tested on Waydroid: cold start from ametone://open, the share sheet and Open with while running) B. Ametone in Android's "Open with" for share links (a share-link intent filter; any server address, path `/share/<token>/`).
- [x] (2026-12-09, SHR-24, SHR-25) The guest view in the app: the list as its own page, laid out like the owner's Shared lists (picture, title, "Shared with You", Play, tracks, time left); back returns to where you were; temporary unless saved. Talks straight to the link's server (`/share/<token>/api/…`, no account), so it works in every mode (phone library, server, processing server, none). Plays through the app's player (lock screen); listens count as guest listens on the owner's side, not in your stats.
- [x] (2026-12-09, SHR-26) Shared with Me: Save on the guest page adds it to a sidebar group under Shared (picture, time left); an ended link greys out as Ended and can be removed. A bookmark, nothing copied. Kept on the device (owner: start there).
- [x] (2026-12-09: owner chose a wider CSP for the desktop app's own server only; links arrive through Import's link field; tested in Electron with and without a library) The desktop app opens share links too (it claims them like the Android app), same guest view and Shared with Me.

## 27. Row menus and Up Next (owner, 2026-12-10; decided, NOT started: build when the owner says)
Mock: https://claude.ai/artifact/3s7tHMLwEwhDRGGbLhzQ95
- [x] Up Next's selection bar: U1, everything in ⋮ ("Play Next", "Remove from Up Next" written out), no icons, like the main selection bar.
- [x] R1 for every row kind: one ⋮ per row, all actions inside it (Select first), no other buttons on the row: Trash (Select, Restore, Delete for Good), Up Next, a Shared list.
- [x] Up Next rows: the owner questions the drag grip ("dragging is from far left, in the middle feels wrong"; "if Play Next exists there is no need for that much control, the user can clear the queue to rebuild"). Read as: drop drag-to-reorder in Up Next and its grip; Play Next and Remove stay in ⋮. Built so (2026-12-10).
- [x] Shared list rows: "Remove from This Shared List" is far too long; use a short label ("Remove from List") in the row menu and the selection bar.
- Already done before this (2026-12-10): Select first in every row menu (right-click and hold), hold opens the menu, the main selection bar's Play Next / Add to Queue in its ⋮, no hover circle, Music Folder with the built-ins.

## 28. Built-in lists explain themselves (owner, 2026-12-10; picked B, queued)
Mock: https://claude.ai/artifact/2YywpZDzV7U1ghCxogDEe5 (option B)
- [x] Every built-in list (Browse, Favorites, Kept Offline, Music Folder, Unresolved, Trash) gets a small grey (i) at the end of its kind line ("Library · Built-in ⓘ"); tap or hover shows one or two sentences on what the list is. The Trash's sub line goes; empty states keep only their title.
- [x] Texts: Trash "Deleted tracks wait here 30 days, then go for good. Restore puts one back where it was."; Unresolved "Tracks missing a title or artist tag wait here. Add as They Are takes them in anyway, Review One by One fills them in."; the others written to match.

## 29. Small queued fixes (owner, 2026-12-10)
- [x] Phones: Import's status goes inside the Import button. The button never changes size (its width is the widest of its labels, stacked invisibly) and nothing is cut short: "Import", then the percentage ("42%") with the button filling left to right, then "Saved ✓" for 4 s, then "Import"; a failure tints it red for a moment (the toast says why). Computers keep their status slot. Before/after screenshots for the owner.
- [x] Tag Separator in Import's Advanced: the long help under the field moves into an (i) beside its title ("Tag Separator ⓘ"), like the other (i) labels.

## 30. Untagged files go straight into the library; Unresolved is the review-later inbox (owner, 2026-12-11; decided, queued)
- [x] A file without a title or artist tag no longer waits in Unresolved: it goes into the library like any other, showing "No Title" / "No Artist" where the tag is empty, so nothing is blank. (Owner: "yes send to library, put temporary Missing Artist or Missing Title so that it's not empty".)
- [x] Display only: the file's tag stays empty; the app shows the placeholder (owner 2026-12-11). One wording everywhere, the one Browse already uses: "No Artist" / "No Title" (not "Missing …"; owner: "not both").
- [x] Unresolved stays, as the review-later inbox: only tracks the user chose to set aside ("Review Them First"); never filled automatically because a tag is missing (owner 2026-12-11: lazy users who skip tagging must not have to go through them one by one).
- [x] Unresolved's header bar gets "Add All to Library" as an icon button (every track in it goes in as it is, after one confirm) (owner 2026-12-11; see 31).
- [x] Every import of several files offers the same three choices (owner 2026-12-11): **Add as They Are** (straight into the library), **Review One by One** (now, in the editor), **Review Later** (into Unresolved). The same three words in: a new Music Folder (LIB-52, replaces Add All / Review Them First), several picked files (IMP-62), This Phone search (IMP-58), a folder or many files on a computer (IMP-06's check list ends with them).
- [x] In Review One by One a skipped file goes to Unresolved instead of being left out (owner 2026-12-11), so nothing picked disappears; Cancel puts the ones not reached there too.
- [x] Spec rules to update when built: IMP-06, IMP-58, IMP-62, LIB-26, LIB-50, LIB-52, PHN-03 (untagged no longer wait in Unresolved by themselves).

## 31. Labels and Unresolved header (owner, 2026-12-11)
- [x] Unresolved's "Add All to Library" is an icon button in the header's button group (beside Shuffle and Look for New Files), its name in the tooltip, not a text label.
- [x] Up Next's "Remove from Up Next" is just "Remove" (row menu and selection bar).
- [x] Other long menu labels shortened as proposed (owner 2026-12-11: "yes, handle it").
- [x] Up Next is hidden by default (desktop full player and phone sheet); while the queue has tracks, the Up Next button carries a small dot at its top-right (owner 2026-12-11; like the other dot marks in the app).
- [x] Up Next has no multi-select (owner 2026-12-11: "too much freedom looks ugly"): its rows keep only ⋮ (Play Next, Remove), a tap plays, Clear in its header. Drop the Up Next selection bar, Select in its row menu, right-click/hold selection there; LIB-49/LIB-51 updated.

## 32. Phone review of 2026.12.2 (owner, 2026-12-11)
- [x] Remove the Before / After switch from Import's preview card (owner 2026-12-11: "adds a new row on mobile and not important enough to keep around"). Turning effects off stays one click through the active-effect pills' × and each group's switch. Spec IMP-24 and IMP-37, and AGENTS.md (preview card layout A, "Turning things off is one click") updated when built.
- [x] Stats › Lists is L1 (mock https://claude.ai/artifact/6H1GGyYPaxy1S5GUjjrzwj, owner 2026-12-11): icon, label, number, chevron in every row. The Ambience row reads just "Ambience" (no "· mostly …" part, no abbreviations) with its time ("0 min") in the number column and an empty chevron slot.
- [x] Where Plays Came From is P2: the note under the title on a phone ("104 plays · 9 wake-ups"), legend in a tidy 2×2 with the short names Device, Hot, Library, Compact (as in Time to First Sound) and the percentages lined up on the right; "Cache" and "library drive" move into the card's (i).
- [x] Toasts are T1 (mock round 2 https://claude.ai/artifact/LnJHNszNsNR9unBshMUqrS): a small pill centred under the header, as wide as its text, status mark (green ✓, red !) centred vertically on the text, no ×. Up to 3 lines, never cut with "…" (owner 2026-12-11: a cut message feels unthought); a message that would need more is rewritten. Every toast leaves after 3 s and never sticks (no pause on hover or after a tap); a tap or a swipe up dismisses it early; it drops in and leaves upward. No notification history for now.
- [x] Keeping toasts within 3 lines (owner 2026-12-11, confirmed): written for the narrowest phone (320 px, about 30 characters a line), so at most 90 characters; a check over every toastInfo/toastError text fails above 90, and in development a longer one at run time logs a warning. All 155 toast calls are rewritten:
  - Fixed short ones stay.
  - Title plus a second line becomes one sentence ("Uploaded 3 tracks to the server", "Keeping 5 tracks offline", "This file has no original, so only its details can change", "Found 4 new files").
  - No names or paths: counts and plain words ("Saved to your library" instead of the server's path, "Saved to your Music Folder", "Added 3 tracks to the playlist", "2 tracks not moved to the Trash" instead of one toast per track, "7 tracks not saved to your Music Folder", "Restored. Some folders need to be picked again" with the folders listed in Settings).
  - No forwarded error text: our own sentence picked by what failed ("Could not open this link", "Could not read that file", "The server could not save this track"); the raw text goes to the log (server log, desktop renderer.log, browser console). Covers the server's 29 `detail=str(e)` and 6 `{e}`-appended details, source plugins' errors, the Android app's 12 rejects that append Java's message, and browser errors. No Details button.
  - "The server is back" is dropped (the away banner going away says it).
  - At the end, show the owner a before/after table of all toast texts.
- [x] Stats tiles (S1, owner 2026-12-11): every stat tile is one number and one short detail that fits a phone, never two facts joined by "·". Library section: Tracks, Total Length, On Disk, Formats tiles, then a strip of three equal counts: Artists, Albums, Genres.
- [x] Import opens at once (I2, owner 2026-12-11, reusing the existing bar, no new spot): a picked file opens the editor straight away (title from the file name, details typable); its upload is the bar's existing first stage (the edge's first segment fills, as getting a link's source does), the Import button is greyed with its percentage until the server has it, and the bar's New button reads Cancel meanwhile (as it already does in a phone review). A failure goes back to the search with the error. Each import has its own id; a late answer of an older one is dropped. Then measure the other slow spots (edit a library track, paste a link, several files, choose the Music Folder, Upload and Add To / Share, Tag Separator change, plugin add/update, connect to a server) before proposing anything for them. (2026-12-11: the worker only timed the demo, whose tiny library answers in milliseconds, and read the code; that result was never shown to the owner and this item was ticked anyway. Done properly on 2026-12-11 evening as the list in 35.)
- [x] Show the owner the Import change: if cheap, a side-by-side before/after video (Playwright's own recording of the phone-sized page, a slow upload); if not, a list of what to try on the phone to compare. No timing numbers needed.
- [x] This Phone search (owner 2026-12-11): This Phone becomes one more entry in the Search card's existing source picker (named "This Phone"), and its own card goes. Its Music / All Audio switch shows only while This Phone is picked; switching updates the list in place. Everything under Android/media/ is left out in both modes (other apps' own files; nobody keeps music there by hand); spec PHN-29 updated.
- [x] Logs (owner 2026-12-11): backend.log and renderer.log rotate at 10 MB, 3 old files kept (AMETONE_LOG_MAX_MB, AMETONE_LOG_KEEP); one line per request no longer logged at INFO; docker-compose.yml gets logging max-size / max-file; the guide documents both.
- [x] Reproduce on the phone build: a toast over the opened full player could not be closed (on paper toasts sit above it: --z-toast 60 > --z-overlay 50).
- [x] Holding a track on a phone opens M1, a sheet from the bottom: the track (cover, title, artist), four big buttons Play Next, Add to Queue, Favorite, Add To, then a short list (Select first, Share, Edit, Keep Offline, Save to Phone, Save File, Delete). Computers keep the dropdown.
- [x] Playback resumes after a call (Android app, PlaybackService): ask for audio focus while playing; a short loss (a call) pauses and remembers it, focus back resumes; a duck lowers the volume; a lasting loss (another music app) pauses without resuming.
- [x] Backdrop and logo react to music after the server was away: a failed analysis is not remembered (today it stays silent for that track until a reload); offline copies keep their analysis; a track with no analysis is measured live from the player's output (as Import's preview already is).
- [x] Rename "Processing only" to "Plugin Only" in the app's words (owner 2026-12-11: "i like plugin only better").

## 33. No semicolons in user text (owner, 2026-12-11)
- [x] Rule VIS-24: no semicolons in any text users read (toasts, errors, help and description lines, (i) hints, empty states, dialogs, server and Android messages the page shows). Rewrite the existing ones (about 31 in the page, 3 in JSX text, 2 Android rejects: "No permission to change files in this folder; add it again", "No permission for this folder; pick it again"); the toast check fails on a semicolon.
- Partial results keep their two toasts (owner 2026-12-11: "leave as is, no need to overengineer").

## 34. Owner review of 2026.12.4 (owner, 2026-12-11)
- [ ] URGENT, Android regression from 2026.12.4 (ametone-android ed92307): PlaybackService asks for audio focus while the WebView's own Chromium AudioFocusDelegate also does (same app, uid 10418); each request takes focus from the other (`handleLoss` in `dumpsys audio`, 21:49:40-43), so every Play pauses again within a second, and the interrupted play() shows "Could not play here" / "Could not play this track". Remove the service's own focus request; resume after a call another way (call state / audio mode back to normal, then Play if a call paused it); Chromium already pauses and ducks for other apps. Device test on the Samsung before release (play, pause, a call in and out, navigation voice). Then a hotfix release.
  - Never again (owner 2026-12-11: "make sure it never breaks again"): an automated playback smoke test on Waydroid in the Android release steps (`scripts/`: install the APK, open a demo track, play, and check after 10 s that it is still playing and that `dumpsys audio` shows one focus holder for the app with no `handleLoss` between them); a release is not published until it passes. The Android release memory note and the repo README say so.
- [ ] Settings › Users role menu: the options' hints are cut with "…" ("Plays, with their own…"), the menu as narrow as its trigger (most likely since the option selects took `fitOptions`, a729d5a). Owner picked A (2026-12-11): the menu is as wide as its longest hint, opening from the picker's right edge so it stays on screen; a hint that still does not fit wraps to a second line, never "…"; the picker keeps its size. Every OptionSelect with hints (Users, Effects' Enhance list).
- [ ] Selecting rows: the round tick is not clickable (a plain span in MediaRow's `actions` slot, which never reaches `onSelect`); a tap on it toggles that row like a tap on the row (library rows, This Phone rows, every list with the tick).

- [ ] Plugin results use the same row as This Phone results (one shared row: cover with the music-note placeholder, duration in the right column, ⋮ with Open), and a long-press selects several, like This Phone; several picked plugin results are imported with the same three choices (Add as They Are, Review One by One, Review Later), which needs importing several links at once (owner 2026-12-11: "sure queue your suggestions").
- [ ] Settings › Users: each person's picture (photo, or the initial) before the name, 32 px, as in the header (owner 2026-12-11; check the row layout at 390 px and desktop). The role description under each name goes (owner 2026-12-11): the role picker's menu already says what each role does.
- [x] Guide, server.md "What These Lines Do": explain the Compose `logging:` block (today only an inline comment in the example).
- [ ] Playlists from plugins (owner 2026-12-11): a playlist link (or an album) lists its tracks as results to pick, like a search. A new optional plugin function returns the items of a link (plugin API stays 1: additive; plugins without it behave as today); `sources.py` interface docstring, the plugin API docs and docs/guide/writing-a-plugin.md and plugins.md updated in the same change; ametone-archive gets it (an Internet Archive item's files) and ametone-livemusic too (a concert's tracks), each released in its own repo and the pins in plugins.py moved. Picked items import with the three choices (shares the "several plugin results" work above).
- [ ] Deleting a track answers at once (owner 2026-12-11: sluggish on a phone with a server): today `deleteItem` waits for the server to move the file to the Trash (on a sleeping library disk, seconds) and then fetches the whole library again before anything changes on screen. The row goes at once (the list in react-query and the player's list updated in place), the server call runs behind it, and a refusal puts the row back with an error toast. Same for batch Move to Trash. Measure before and after.
- [ ] The app opens at once whether or not its server answers (owner 2026-12-11: a server that is often off must not make people wait to play what is offline). With a remembered library (away memory), the app starts on it straight away and checks the server in the background: offline copies play at once, rows not kept on the device are greyed as in away mode, and the away banner shows only when the check fails; when the server answers, the lists refresh in place. Only a server never seen before shows a "connecting" state (then "can't reach" after about 3 s). Today the first `/config` request has no time limit and the page waits for it (Android's connection timeout, about 10 s, then "can't reach"); not caused by 2026.12.4.
## 35. Reactive by default (owner, 2026-12-11)
Design rule (spec VIS-25; owner locked 2026-12-11: "fine, as long as the final state is not stuck or wrong"): an action changes the screen at once and the server works behind it. The cached lists are updated in place, never downloaded whole again after a change; if the server refuses, the screen goes back to the true state with an error toast. A success toast ("Moved to the Trash") still waits for the server's yes, so nothing claims a result that has not happened. Where a result cannot be known ahead (opening something, looking something up), the screen moves at once to a waiting state that says what it waits for, never to a made-up result.
- [ ] Selection bars are B (mock https://claude.ai/artifact/N4DFG9YugNQpwqnsHX1tYt, owner 2026-12-11; C2 rejected: the count is no longer centred): × and the count, then one "Actions" button that opens every action as words, in the Library, Unresolved and This Phone bars (and every other selection bar). This Phone's and Unresolved's import actions are menu items (Add as They Are, Review One by One, Review Later).
- [ ] Delete / Move to Trash, one or several (the item in 34).
- [ ] Restore from Trash.
- [ ] Add to / Remove from a playlist: the row moves at once.
- [ ] Unresolved's selection actions (Add as They Are, Fill In From File Names).
- [ ] No full library download after a one-track change (owner 2026-12-11: "why is it so inefficient"). Today these fetch the whole `/library` list again although the app already holds the new state: every counted play (`player/events.ts` countPlay, after `updateTrack` already set the count), Favorite from a row (`trackActions.ts` toggleFav) and from the player (`trackSync.ts`), delete and restore (`trackActions`, `TrashScreen`), saving an edit (`editMode.ts`, `library/edit/EditForm.tsx`), Unresolved's Add (`UnresolvedScreen`), selection actions (`selectActions`, `otherActions`). Each updates the cached list in place from what the server answered. Whole-list fetches stay only where many tracks change at once on the server: batch edit, Tag Separator rewrite, rebuild, a folder import, Look for New Files.
- [ ] Opening a library track in Import to edit: the editor opens at once and the original loads behind it (as a picked file, IMP-66).
- [ ] Pasting a link: the editor opens at once, "Looking up the link…", while the plugin answers; a failure goes back with an error.
- [ ] Stats, first open: the last report shows at once and refreshes behind it.
- [ ] Choosing the Music Folder: shows its progress while it reads (MOCK FIRST, owner 2026-12-11: "i will need a mock before i can accept anything").

## Deferred
- Plugin ideas (owner, 2026-12-06; Internet Archive is done: ametone-archive, preinstalled through plugins.py DEFAULT_PLUGINS): a universal link resolver via song.link (Spotify, Apple Music, Deezer, Tidal, YouTube Music links); Bandcamp; SoundCloud. Not now: podcasts (RSS).
- Metadata provider plugins, a new plugin kind (owner: for later): MusicBrainz lookup (free, no key, 1 request a second) and AcoustID fingerprints (free API key for non-commercial use; needs Chromaprint's fpcalc) to fill and fix tags, LRCLIB lyrics; later AI search, and recognising a song you hear (Shazam-style: microphone, other apps' sound on Android 10+, system sound in the desktop app; needs a recognition service such as AudD or ACRCloud, not AcoustID). Deferred (owner, 2026-12-06).
- (Done another way: a library track is edited in Import, with its effects card and preview. The phone's own tracks keep the old editor, without effects. The desktop "use first" button was dropped: dragging the address list is enough.)
- my-you-eye requests for the owner to file (`.dev/port/my-you-eye-notes.md`): a drop line in SortableList; a muted title suffix in MediaRow (subtitle).
- TODO.md: Play Store, widget, metadata search. (Done since: sized cover copies, ambience cached offline, lock-screen controls through the app's PlaybackService, other sites through plugins.)
- Version compatibility, what is left of section 16: a format stamp on the library (3) and `.devN` versions between releases (4).
- Open with Ametone (owner 2026-12-02, agreed for later): Android ACTION_VIEW audio/* and desktop file associations; double-click plays once and offers Add to Library (PHN-21, DSK-11).
- Library list and stats fetched as changes since last time (owner 2026-12-02 caching list; docs/next-round-design.md "still open").
- Language packs (owner 2026-12-11, for later): every text the app shows in a message catalog generated from the code (the English stays in the code, wrapped; a tool such as Lingui extracts it, so the catalog never goes stale), a translated copy per language, server and Android messages sent with a code the page translates, plurals and dates per language; the 90-character and no-semicolon checks run on every language. Write a plan section for approval before any code.
- Desktop app as a home server (owner 2026-12-11, for later: "good feature for later"): a fixed port on the home network, sign-in turned on for it, its address or a pairing code shown, the computer kept awake and the server kept running from a tray icon (optionally at login), a guide page. About 3-5 days.
- AGENTS.md (owner 2026-12-11, for later): widen "a change users see in setup, settings or environment variables updates its guide page" to any change users can see that the guide describes.
- Merge to main and release when the owner says.
