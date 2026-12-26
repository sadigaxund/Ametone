# Plan

What is agreed and not built yet. Build from the top, tick an item in the commit that builds it, and drop it at the next release (the changelog and git keep what was done). Agreed behaviour goes into `docs/spec/` as it is built.

## Open

- [x] **Plugins from `AMETONE_PLUGINS` can be updated.** Settings says "Change the version in AMETONE_PLUGINS to update" and offers no button, but a changed version there is not installed either: the start only looks whether each plugin is there (`startup` in `backend/ametone/plugins.py`), and an address without a version has none to change. To build: a plugin whose address or name has no version gets the Update button like one added in Settings, and the server remembers the release picked, also through restarts and later builds. One that names a version stays on it, Settings says so, and a changed version is installed at the next start. With it: a guard for both, SET-30, SRV-11 and the plugins page of the guide.
- [x] **A link to several tracks does not flash the editor.** Every pasted link opens the editor at once (`runSearch` in `frontend/src/features/download/source/actions.ts`, IMP-70), and one to several goes back to the search when its list arrives. To build: a plugin tells from the address alone, without a request, that a link names a list (an optional call beside `items`); the search then stays and shows loading rows until the tracks are in. A link to one track opens the editor at once as before, and so does a link whose address does not tell (see Later). With it: IMP-68, IMP-70, the guard `link-list-check.mjs`.
- [x] **An import queue on the server.** Add and Review Later on several results are worked through by the page, one after another (`importLinks` in `frontend/src/features/download/source/importLinks.ts`): a page that is reloaded or closed leaves the rest out, and failures are only counted in a toast at the end. Wanted: the page sends the whole list once and the server does the rest. To build:
  - The queue is kept on disk and goes on after a restart. An item already waiting or already in the library is not taken twice, so sending a list again is harmless.
  - Each track shows in the library as soon as it is in. A failed one is tried again by itself a few times, then listed with its reason and Try Again.
  - Progress: a pill in the toast's shape and place ("Importing 4 of 10", a ring), which stays until all is done and opens a list by a tap: the track coming in now, those waiting, the failed ones with their reason and Try Again, and Stop. The list is a sheet on a phone and a small panel on a computer, not a library view. The same pill can serve Upload progress (Later).
  - On a server without a library the server keeps the finished files for a while, and the app takes them into the Music Folder when it is open.
  - Skip and Cancel in a review use the same queue. An older server keeps today's way.
  - Built: the queue on the server, the page sending and following it, the files on a server without a library, "not found" told apart (IMP-77). The look is picked: a pill in the toast's place with a ring and "Importing 4 of 10"; a tap opens a small panel under it on a computer and a sheet on a phone, with Now (the track and its progress), Waiting, Not Imported (reason, Try Again) and Stop in its header.
  - A track that cannot be found in any source is told apart from a failed download: it is not tried again by itself, and its reason in the list says so in our own words (today the real reason is only in the server's log, and the page says "could not be added" for 3 seconds when all are done).
- [x] **Better matches for links whose audio comes from another source.** The links' plugin asks the video source for 8 results and takes one within 8 seconds of the right length (`best_match`); the artist is not compared, and a song whose album version is not among the 8 is not found. To build: the video plugin offers a song search (YouTube Music's song results, the album versions), asked first; today's search stays as the fallback, with the artist compared. Only plugin files change.
- [x] **All details a link's source knows are filled in.** The editor (`hydrate.ts`) and the import of several results (`importLinks.ts`) take only title, author and the year of `upload_date`. To build, in both places and in the import queue alike:
  - **Artists:** a plugin may answer `artists` as a list, used as it is. A text is never split at commas, names hold them ("Earth, Wind & Fire"). Without the list, `author` stays one artist as today.
  - **Album:** plugins answer it already, Ametone drops it.
  - **Year** stays the year of `upload_date`.
  - **Track number**, an optional answer, into the Track tag. **Genre** stays empty: Ametone reads none from a link, and no source names one reliably.
  - The plugins: the links' one takes artists from the embedded player, album and track number from the page; the video one takes artists and album where a music track names them, a plain video keeps its channel name; both archive.org ones answer all creators, not only the first, and the track number.
  - **The same track again.** Names and ids come from title, album and artist, so a track imported before would come in a second time under its fuller name. An import of several leaves a source item alone when the library has it whole (not only a cut of it), compared by the link's item, so the same song from two sources is two tracks. A second copy on purpose is made in the editor, as today.
  - With it: the guide's Writing a Plugin page, `docs/spec/import.md`, a guard with a stand-in plugin, new plugin versions.
- [x] **A click below a tag field reaches what is there.** Artist, Album and Genre open their whole suggestion list when focused and again after a value is added (my-you-eye TagInput asks with an empty text), and the list covers the fields below: a click on Album or Year picks a suggestion and keeps focus in Artist. To build: the list opens only while something is typed (a field's `suggest` answers nothing for an empty text), in every tag field of the app.
- [x] **Copy From lists only tracks in the library proper.** It lists Unresolved tracks and tracks whose file is missing (`CopyMetaDialog.tsx` takes `/library` whole). Tracks in the Trash are not in it. To build: both are left out.
- [x] **A tap on an empty custom-tag row adds one.** The rows that fill the Metadata card are inert (`FillerRows.tsx`). To build: a tap on one adds a row, like Add, and the text cursor goes into its key field. Nothing else changes in how the rows look.
- [x] **Add To marks the playlists a track is in.** Shared lists say "Already in it", playlists say nothing (`trackMenuModel.tsx`, the sheet on a phone and the submenu on a computer); adding again changes nothing and says nothing. To build: playlists say "Already in it" too. The playlist list does not carry its tracks, so the server says which playlists hold the track.
- [x] **Artist names in the player open the artist.** Built as one link for the line (several artists: a menu of them), since the scrolling line takes text only. To build: in the full player each artist is its own link to the artist's Browse page and the player closes; the mini bar stays as it is (a tap opens the player); tracks without one (a link's, an opened file) keep plain text.

- [x] **Import review fixes.** From the design review of the Import tab. To build:
  - **Files after a search:** Files and the page-wide drop come back when the search field is emptied (`source/actions.ts:87` hides them for good today); a search with no results says so in the page, not only in a toast. IMP-01.
  - **New keeps the results:** New keeps the search text and its results, as it keeps the picked source (`actions.ts:207`).
  - **Overwrite asked first:** the overwrite question comes before the bar shows progress (`pipeline/saveFlow.ts:57-76`).
  - **Waiting shown in the preview card:** while a link or file loads, the card shows what it waits for. The look is open: mockups of a few ways first (the thin line with text was not liked).
  - **Tab order:** Year before Genre in `MetadataFields.tsx` (nothing moves on screen).
  - **Slider tracks** at about 3:1 against the card, in the app's theme; a note for my-you-eye too.
  - **Field outlines and grey buttons** at about 3:1, through the border colour, everywhere.
  - **Phone tap areas** of at least 44 px without a change in look: trim handles, (i), slider resets, × on pills and chips.
  - **Spec:** the effect pills use the accent colour (IMP-21, AGENTS.md say pink).
  - **Text:** "Audio Effects", "Copy Metadata From…"; "1.25×" with a times sign; "Saved ✓" in the success colour; "Tap to choose files" on touch screens; no "No custom tags…" sentence above the empty tag rows.
  - **Keyboard:** Space plays or pauses the preview, Ctrl+S (Cmd+S) saves; "No effects" is not a tab stop (`PillsRow.tsx:18`).
  - **Loudness off by default**, and Output's mark and "No effects" agree: the mark shows only what differs from the defaults (today on-by-default Loudness and Trim show it). IMP-26, IMP-27, the guide.
  - Built: all of the above. Grey buttons have no outline of their own, so the lighter border colour does not reach them. The waiting state is picked: quiet placeholder bars where the loudness bars go, a spinner in the play button and the status beside it ("Looking up the link", "Waiting for the file"). Grey buttons stay as they are.
- [x] **Library review fixes.** From the design review of the Library tab and the player. To build:
  - **Field pickers on a phone** (sort, filter fields): the list fits the space under its button, and its search field takes focus only with a mouse (`components/local/GroupedPicker.tsx:72, 86`).
  - **Sort direction in a playlist:** the button stays, greyed, with "Playlist Order has no direction", instead of disappearing (`SortMenu.tsx:45`, VIS-08).
  - **New Playlist in a track's Add To on a computer**, as LIB-47 says (`RowMenu.tsx:189-199`).
  - **The track menu in groups:** lines after Select, Add to Queue, Add To and Save File, on a computer and in the phone sheet.
  - **The phone track sheet:** Delete in the danger colour under a line, as on a computer (`TrackSheet.tsx:42`). The sheet header's bottom line goes, so the four big buttons no longer touch it and no height is spent on a gap.
  - **Right-click** on a track row opens the menu at the pointer, as Trash and Up Next rows do.
  - **"Minimize Player"** for the controls that only shrink the player (`FullPlayer.tsx:66`, `PlayerSheet.tsx:41`); "Close Player" stays for the ones that stop playback.
  - **Keyboard:** outside text fields, Space plays or pauses, Shift with the arrows goes to the next or previous track, the arrows seek.
  - **The sleep menu** opens toward the player (`SleepMenu.tsx:60`, `align="start"`).
  - **"Ended"** in the sidebar readable (3.4:1 today, the whole row is dimmed in `SharedEntry.tsx:22`): only the picture and title are dimmed.
  - **One sentence** in the empty player panel ("Pick a track to play.").
  - **Add To for several tracks** keeps its sheet, with the Shared lists added (`SelectionBar.tsx:34` passes none).
  - **The Favorites heart in Unresolved** shows greyed (VIS-08).
  - **No "tap" in tooltips on a computer:** the sort direction says only "Newest first" or "Oldest first" (`SortMenu.tsx:46`).
  - **Focus after the phone track sheet closes** goes back to the ⋮ it was opened from; after a selection is cleared, to the list.
  - Stay as they are: ended Shared lists in Add To (tracks may still be added), Batch Edit in the Filter popover, the selection's Actions button.
- [x] **Playback that waits on the server.** On a phone opened after a while, a track kept offline took long to start, and picking another one reset the player (not reproduced, no logs). In the code: when another device was the last to play, this device shows that device's track, and Play first asks the server to take over (`handover.ts` `takeOver`: `take`, then `started`); those requests have no time limit (`api/client.ts` limits only reads), so a connection that went stale while the phone slept can hold Play. To build: a time limit on the takeover's requests, after which the track plays here and the server hears it later (as with the server away); and playback state that expires: a device that has not played for some time (an hour, to confirm) is not shown on another device that opens, which shows its own last track instead. Seen on the phone's system log: the app had been closed by Android and started fresh, its first sound came about ten minutes after it opened, and it read about 95 MB from storage at that moment (a kept-offline file read whole before playing is a second lead). Reproduce on purpose first: the app closed in the background, then opened on a kept-offline track, each step timed. Built: the expiry after an hour (PLY-52); the time limit on the takeover's requests was already there (5 s per answer, `postShared`), but not yet in the phone's version. The slow start, reproduced on Waydroid: after a fresh start a kept track was asked from the server until the first sync ended, so with a silent server it stayed at "Loading". `appCopy.ts` now asks the stored files themselves: the first sound is there about 0.1 s after the tap (`scripts/kept-offline-check.mjs` in ametone-android).
- [x] **A check for Title Case.** VIS-06 has no check, so titles drifted ("Audio effects"). To build: a guard like the toast check that finds visible titles, headings, labels and tab names in the frontend and fails on ones not in Title Case, with a short list of allowed exceptions; then fix every one it finds, in all tabs.
- [x] **The drop zone on computers.** It stays as it is (the shapes drawn were no improvement). It takes about 60% of the empty Import page. It was made near square on purpose, but is larger than needed. The way is open: mockups of a few sizes and shapes when this starts.
- [x] **Story cards readable on bright colours.** White text on the cyan story colour is 2.1 to 2.8:1, on red and green 3.4 to 4.3:1 (`.story-field[data-tone]` in `app.css`, chart tokens). To build: a deeper end to those fields so the text is at least 4.5:1, the colour kept.
- [x] **The ended share link's page looks like Ametone.** Today a bare page in the system font (`_GONE` in `routes/share.py`). To build: the app's font, the logo and the dark background, the same words.
- [x] **The share dialog opens without a ring on "Once".** Opened by a mouse, a focus ring sits on "Once" while another duration is picked. To build: read why, then open with no ring or with the focus on the picked one.
- [x] **Switches answer a 44 px tap on phones**, like the other small controls (`data-hit`), with no change in look.
- [x] **Pictures of tracks kept offline show in the player.** A list row asks for the small picture (`s=96`), the player for the whole one (`trackCover` in `NowPlayingBody.tsx`), and each is kept only if it was shown before (the browser's own cache, and by address in the desktop app's stored answers, `remote.py` `_store`). Keeping a track offline keeps its audio alone, so with the server away a row has its picture and the player a note, and a picture that failed is not asked for again. To build: the player shows the small picture at once and the whole one over it when it comes; keeping a track offline keeps its whole picture too (one per picture, not per track); a failed picture is asked for again when the server is back. Guard: server away, a kept track never played before shows its picture.
- [x] **The full player on computers.** Three things: over your own image the darkening still follows the library page behind it (`contentBoxes` in `readability.ts` reads `#app-main`, which is only hidden, and nothing redraws the layer when the player opens); it slides in but has no way out (`FullPlayer.tsx` returns nothing at once, `full-player-in` has no reverse); and wanted: as close as possible to the phone's player (its own backdrop from the cover instead of the wallpaper and its effects, the same slide open and closed). Picked: today's layout on the blurred cover, also closed by a drag down.
- [x] **Each list keeps its own sort order** (LIB-67), on the device.
- [x] **Release the plugins:** ametone-spotdl 1.3.0, ametone-ytdlp 1.3.0, ametone-archive 1.4.0 (and Ametone's pin for it), ametone-livemusic 1.3.0.
- [x] **Design review of the rest, after the items above:** Settings, Stats and the share pages, with the same review as Import and Library. One combined report of its findings for the owner to decide on; a release may follow.

### Agreed, not started

- [x] **The Music Folder row says how much space it takes.** In Settings › Library of the Android app: "1,204 tracks · 8.1 GB", without the folder's name in front (the list's own header shows it). The sizes are known already (`size` of each track in `api/local/db.ts`). A folder that can no longer be read keeps its name in the message (`PhoneLibrarySection.tsx`, PHN-15).
- [x] **The Music Folder list shows its Size beside a server too**, like every other list: Tracks, Length, On the Server, Size (`shownStats` in `FolderHeader.tsx` leaves it out). The sizes come from the phone's own tracks, not from the server's list of sizes. To check: the same number as in the Settings row, with and without a server.
- [x] **No system picker, no crash: what needs it is disabled, never hidden.** Fire OS has no folder picker, and Choose Music Folder crashes the Android app there. The app asks Android which pickers exist (folder, open file, save file) and tells the page once at start.
  - Without the folder picker: Choose Music Folder (empty Library, Settings › Library, the folder banner) and saving tracks to the phone (`saveToFolder.ts`, `keepProcessed.ts`) are greyed in place, with the reason in reach.
  - Without the file pickers: Choose Files in Import and the backup's Export and Import, each by its own check.
  - The native calls catch a missing picker too and answer with an error (`AmetoneLibraryPlugin.java`: `pickFolder`, `saveFile`, `pickAudio`).
  - To check: a device without pickers (nothing crashes, nothing moves) and a phone (unchanged).
- [x] **Arrow keys move the selection, on a TV and on a computer.** One shared piece over the same screens, no separate TV screen:
  - Look: a white outline, 3 px, with a thin dark gap outside it, the same for everything that can be selected. Blue stays for state (the playing track, the open tab).
  - The outline goes round the whole row. Today it is drawn on the row's main button, which ends before the heart and ⋮ (`data-row-main`, 610 of 668 px), in track rows and in the sidebar's entries: fixed for every row built that way, also with Tab today. If the library's MediaRow should do it itself, note it in the library notes.
  - Areas (top bar, sidebar, list, player, open menu or dialog): arrows stay inside one until its edge, then go to the next. Each area remembers its last selection. Something is always selected.
  - A track row is one stop: OK or Enter plays. Right goes to the heart, then to ⋮; Up and Down from there go back to the tracks. Holding OK opens the menu too, and closing it returns to the track.
  - The page scrolls so the selected row is never under the player.
  - Search: Down from the field (or closing the keyboard) goes to the first result. The player is reached after the last one.
  - The remote's Menu key opens the full player from anywhere, with Play / Pause selected. To check first: that Fire TV hands the key to the app; if not, back to the owner.
  - The song moves only when asked: on a TV Left and Right never seek by themselves (`app/shortcuts.ts`). The seek bar is passed over until OK takes hold of it: then Left and Right move 5 s, OK or Back lets go.
  - TV: on from the start (the Android app tells the page it runs on a TV). Computer: on after Tab, off with Esc or a mouse click; until then the arrows seek and scroll as today. Phone: touch stays as it is.
  - First the top bar, sidebar, lists, menus and player. Import's editor last or not at all.
  - Guards: every main screen walked with arrow keys, nothing out of reach, no lost selection, the outline as wide as its row; on a computer the arrows seek and scroll before Tab.
  - Docs in the same commit: the rules in `docs/spec/` (navigation, visual language, player), the map in `AGENTS.md`, and the guide: a short "On a TV" part in `android-with-server.md` (install, connect with a code, the remote's keys, effects off on a small stick, the phone or a browser as the remote with the same account), one line in `android.md` pointing to it, and the keys for a computer in `desktop.md` and `web-client.md`. No page of its own.
- [x] **Effects do not close the app on a device with little memory.** On a TV stick with 1 GB, Fog and Rain with a library open left 26 to 49 MB free and Fire OS closed the app 7 s after each start; with both off 258 MB stayed free.
  - Such a device starts with Background None and Rain off for every new account; every look can still be chosen.
  - Closed right after starting: the next start is without effects, once, so Settings can be reached.
  - Why the rain takes about 75 MB of graphics memory, and Fog 14 frames a second there: measured, then made lighter.
- [x] **Each list keeps its own search and filters.** A search or filter set in one list follows into the next (`stores/libraryUi.ts` holds one of each), so a full playlist can say "No tracks match". To build: search, filters, Only Favorites, Only kept offline and Only missing files are kept per list, as its sort is (LIB-67, `stores/listSorts.ts`), in memory only. Phone and computer the same. With it: LIB-67 or a rule beside it, the guide, a guard.
- [x] **The greyed Ambience mixes are readable.** While Background Sound is off the mixes are drawn at 60 % (`AmbienceSection.tsx`), their descriptions about 3.9 to 1 and the badges about 3 to 1, although a press starts them. To build: at least 4.5 to 1 for both, in every look and surface, phone and computer.
- [x] **Hot Copies once in Server Storage.** With the cache on the library's drive the section shows a "0 MB of 0 MB" meter and a row that says Off, both named Hot Copies (`ServerStorageSection.tsx`). To build: no meter there, only the row.
- [x] **Ambience: the mixes in one row.** The mix cards stand in one row that scrolls sideways with a faded edge, on a phone and a computer, and nothing that can be pressed is greyed while Background Sound is off (this replaces the greying of the item above; `AmbienceSection.tsx`).
- [x] **Stats tiles name the period they compare with**, so it is never cut on a phone: the ranges are the last 7, 30 and 365 days, so no month's name is true: "more" or "less" (`StatsView.tsx`).
- [x] **Texts and times.** Import's Files card: "One file opens here. With several files or a folder, you choose what happens next." and its (i); empty playlist: "Open a track's menu and choose Add To."; empty Shared list: "Add some with ＋, or from any track's menu with Add To."; empty library: "Import a track and it will show up here."; "Favorites" for every "favourites" on screen; Stats lists in Title Case ("Forgotten Favorites", "Never Played"); On Repeat: "Played to the end 215 times"; Completion Sound: "A water drop when an import or download is done."; times in Import as `0:00`, like the lists and the player.
- [x] **The storage meter.** "Free" becomes "Budget Left", and the Android app shows the phone's real free space (`OfflineMeter.tsx`, SET-16).
- [x] **Server and Proxies are one block** in Settings › Library of the Android app, called Server: the address list as it is, and beside Check Now a ⋮ with Change Server and Disconnect. The highlighted row and its dot say what is connected; without a server only Connect to a Server shows (`ServerRow.tsx`, `AppAddresses.tsx`, `PhoneLibrarySection.tsx`).
- [x] **Public Address moves into Settings › Library** and the Sharing section goes (`SharingSection.tsx`, `SettingsView.tsx`), for the same people as before. With it: the two hints in the Share dialog, SET-45, `docs/spec/roles.md`, and the guide's `cloudflare.md`, `https.md` and `server.md`.
- [x] **How many match, in the search field.** While a list is searched, "1 of 7" stands in the field to the left of its ×, which stays where it is; in Browse too. The header keeps the whole list's numbers, whatever is searched or filtered (`LibraryToolbar.tsx`, `SourceHeader.tsx`).
- [x] **A switch knob's shadow falls evenly**, so its gap looks the same on every side (`glass-parts.css`, VIS-31).
- [x] **Reordering a playlist's tracks from its menu.** The rows show no drag handles. Reorder, a new item in the menu behind the pencil in the playlist's header, shows them, with "Drag tracks into the order you like." and Done in place of the toolbar, and without the hearts and ⋮ meanwhile. The same on a phone and a computer (`TrackList.tsx`, `SourceHeader.tsx`, LIB-12). Greyed while the list is sorted, searched or filtered.
- [x] **Desktop app on a server behind Cloudflare: "Internal Server Error".** `_send` in `backend/ametone/remote.py` passes the window's `Accept-Encoding` on to the library server; Cloudflare then answers in zstd, which httpx cannot unpack here (gzip and deflate only). `GET /library` fails in `_send_library` (`resp.json()`), and other JSON answers go to the page and into the offline store still packed, without their encoding header. Only through such a proxy, not at a home address. To build:
  - `accept-encoding` joins `_DROP_REQ`, so httpx asks for what it can unpack.
  - `_stored` skips a JSON answer it cannot read, so what is already stored that way does no harm while the server is away.
  - A check with a stand-in server that answers in zstd when it is offered: the library, another list, and the stored copy. Then the whole `remote_check.py`.

- [x] **Tinted reaches the buttons too.** With Surfaces on Tinted, Play, the toolbar's buttons and its search field, the sidebar's icon tiles, the filter chips and all other neutral buttons take the glass's hue; today they are a fixed grey (`glass.css`, `glass-parts.css`). Ground `oklch(0.32 0.085 var(--glass-hue) / 0.7)` under the light film, the search field `oklch(0.26 0.068 …)`. Switches, the header's button group and the accent's own buttons stay; Solid, Frosted and Clear stay. To check: text and icons at 4.5 to 1 in every hue, pressed and greyed buttons, phone and computer. Rule VIS-34, the guide, `surfaces-check.mjs`.

- [x] **Open lists stay put: a pressed button.** A list opened from a raised button (the filter's field, Sort, every Picker) moves while the button is held: the press shrinks the button (`scale: 0.97`, `glass.css` line 59) and the list is placed again on every frame from the button's drawn box (my-you-eye's `PopoverContent`, `updatePositionStrategy: "always"`). To build: a button that holds an open list (`aria-expanded="true"`) does not shrink; check every kind that opens one (Picker, Select, ⋮ menus, the filter).
- [x] **Open lists follow the page when it scrolls.** The filter panel and every open list lag behind the page while it scrolls: they sit outside the page (a portal) and are placed again by script one frame later than the page moves. Picked: a small list (Picker, Select, ⋮ menus) closes when the page behind it scrolls; the filter panel is drawn inside the scrolling area and moves with it. Written down in the library notes too.
- [x] **Which way an open list opens.** Today a list opens upward when the room below is smaller than its full height, and turns while the page scrolls (Sort's list on a phone). Agreed for every list (Picker, Select, ⋮ menus): it opens downward and takes the room there, scrolling inside; upward only when less than about four rows fit below; its side is chosen once when it opens and kept until it closes.
- [x] **The pin before the name on Browse cards.** The pinned mark leaves the picture (the 26 px accent circle in `FacetCard.tsx`) and becomes a small filled accent pin before the card's name, on round and square covers. Rules: the pin does not count in centring the name (the name is centred on the card as if the pin were not there); the pin's flat top lines up with the top of the name's capitals and the flat bottom of its head (not the needle) with the name's baseline; it may reach into half the gap between cards, and the name leaves it room on both sides. The hover pin (computers) and the tile's menu stay as they are. To confirm with the owner from the mock.
- [x] **Browse grid: no jump when coming back.** Opened as a grid (the chevron), then a group, then Back: the grid shows its cards packed to the left for a moment, then spreads them. `useColumns` in `BrowseGrid.tsx` starts at `Infinity` cards a line and measures only after the first picture, so `justify-between` comes a frame late. To build: measure before the first picture (a layout effect), checked by frames on phone and computer.
- [x] **Sidebar headings line up with the rows.** A group heading's word starts at `pl-3` (`GroupHeading.tsx`), not at the row pictures' left edge, and its + (`icon-sm`) sits at the row's end, not over the rows' ⋮. To build: the word starts where the pictures start and the + centres over the ⋮, measured from pixels at 100, 125, 150 and 200 %, phone and computer; the same for every heading (Playlists, Shared, Pinned, Shared with Me) and the empty-group lines.
- [x] **Every change of your own waits while the server is away.** Only Favorites, plays, detail edits and a playlist's tracks wait today (`changeOf` in `api/away/writes.ts`, PHN-12, SRV-40); every other write gets the away answer and is put back ("Could not change the pins"). To build, each kept on the device, shown at once in the remembered lists and sent with the rest (`/changes` takes the new kinds, the latest wins per thing):
  - Pins (`PUT /pins`).
  - Playlists: New Playlist, rename and description, delete, the sidebar's order (`POST /playlists/reorder`).
  - Looks and EQ profiles (`PUT /fx-presets`).
  - Shared lists' own changes (`PATCH /shares/{token}`: title, tracks, order, Keep Up to Date, extend, end).
  - Move to Trash, Restore, Move to Unresolved, Resolve.
  - A playlist whose tracks were never opened on this device still takes Add to… (today refused).
  Still need the server, with the away sentence saying so: new pictures (covers, playlist, share, account and Browse pictures), import and save, effects on a track, batch edit, a new Shared link, emptying the Trash, settings, plugins, accounts. PHN-12, SRV-40, the guide and `waiting-changes-check.mjs` (one case per kind) follow.

- [x] **Settings › Plugins: a shorter line under the title.** Add Plugin's (i) already explains what a plugin is and where it comes from, so the section's line ("Plugins run on the server. A source plugin adds links and search to Import. Checked for updates when the server starts.") becomes one short sentence. Proposed: "Add sources for Import." with "Checked for updates when the server starts." kept only while that is on. To confirm the words with the owner.

- [x] **Add To: a list that already holds the track.** Today its row is greyed with "Already in it" at its end (`holding.ts`, `trackMenuModel.tsx`, `RowMenu.tsx`, `AddToSheet.tsx`), which takes much room. Picked: a tick in the accent at the row's end, the row greyed, "Already in it" kept as its name for screen readers; phone and computer the same, playlists and Shared lists alike.

- [x] **Library Away only when the server is really away.** The desktop app's backend reuses a connection the library server closes at the same moment: both drop idle connections after 5 s, and the player's reports come every 5 s, so a report now and then gets no answer (`RemoteProtocolError` in its log, nearly all 5.0 s after the request before). One such failure makes `forward()` in `remote.py` look for another address or answer "away". To build:
  - The server keeps idle connections about 60 s (uvicorn `timeout_keep_alive`), the desktop app's client about 30 s, so the client always lets go first.
  - A request whose reused connection died before any answer is sent once more on a fresh one (the server never got it).
  - Away, or another address, only when a fresh look at the server also gets no answer.
  - The player reports every 15 s while playing (and at once on play, pause, seek and a new track); a device silent for 45 s counts as gone (`REPORT_MS` in `handover.ts`, `GONE_S` in `playback.py`).
  - A check: a server that closes idle connections at the client's interval, nothing goes away; the guide and spec where they name 20 s.

- [x] **A plain icon for tracks without a tag (LIB-48).** No Album, No Artist, No Genre and No Year in Browse show their icon, not the picture of the group's first track, on the card and on the group's page, phone and computer (`cover` in `frontend/src/features/library/browse/useFacetCovers.ts`).
  - [x] **Groups without a picture do not flicker on the way back.** A group whose first track has no picture still asks for one each time the grid opens: `useFacetCovers.ts:32` uses `coverUrl`, which always gives an address, while `trackCoverUrl` gives none for a track known to have no picture (`cover_hash` empty). Measured on returning to the grid: three such groups, three requests answered 404, the tiles empty for two to three frames on a local server, as long as the answers take on a slower one. A picture that failed is forgotten when the grid is drawn anew, so it happens every time. To build: the group's picture comes from `trackCoverUrl` (`Facet` carries the first track), on the card, the group's page and in the sidebar's Pinned; in Browse on shared pages too (`GuestView.tsx:85, 131` use `coverUrl` the same way). An address that answered "no picture" is remembered until the track changes, for tracks the server has not looked at yet. Guard: no request and no empty frame on the way back.
- [x] **One way for everything that sounds (PLY-67).** `frontend/src/app/sounds.ts`; in the Android app a silent looping track takes the system's sound for what is not a media element. Left: the same check on the Samsung.
- [x] **The faded edge of sideways rows grows with the scrolling (VIS-46).** `frontend/src/app/fadeEdges.ts`, until my-you-eye#231.
- [x] **Ticked checkboxes keep their colour on glass.** `styles/glass-parts.css`; guard `surfaces-check.mjs`.
- [x] **Search Details (LIB-75).** `backend/ametone/details/`, `frontend/src/features/details/`. Left: Discogs, as a metadata plugin that asks for its key in Settings › Plugins.
- [x] **History of a track's edits (LIB-76).** `backend/ametone/history.py`.
- [x] **Pictures for instruments.** After groups can stay in Browse without songs; no placeholder tracks.
- [x] **Pinned groups first in Browse (LIB-72).** `pinnedFirst` in `features/library/browse/facets.ts`.
- [x] **Groups that stay in Browse (LIB-74).** Left: the library's placeholder track goes once the server has this version.
- [x] **One sheet for every menu on a phone (LIB-73).** `features/library/MenuSheet.tsx`.
- [x] **Dangerous actions that act at once.** Remove Photo and Remove in Shared with Me ask; Remove Image waits for Save in Change Image.
- [x] **Keep Playing When Closed on the desktop.** Agreed: the setting, off at first. Closing the window then hides it, and a click on Ametone's icon in the system bar opens a small player with a large cover, the seek bar and five buttons; the window icon beside the heart opens the app. The window keeps the system's own title bar and buttons. On Wayland the desktop decides where the small window appears.
- [x] **Batch Edit keeps the order.** Renaming or deleting a tag, or replacing a value, saves a track's artists, albums and genres in alphabetical order, since `apply_metadata_edit` (`backend/ametone/store.py`) falls back to the index's sorted lists; the main artist and the file name can change. Take the order from the sidecar. Edits that leave the lists out keep it already; renaming and replacing inside a list are left.
- [x] **Batch Edit keeps the separator.** Replacing a value inside a custom tag joins the values with `|` whatever the track's own separator is (`library_batch_edit` in `backend/ametone/routes/library.py`), so the editor reads them as one value. Join with the track's `delimiter`.
- [x] **Custom tags are split only at the track's own separator, everywhere (IMP-48).** The fields do so; these still split at commas too: Browse and what uses its values (`customTokens` in `frontend/src/features/library/browse/facets.ts`), the suggestions (`backend/ametone/database.py`), Batch Edit's replace (`backend/ametone/routes/library.py`), and genres from a source (`GENRE_SPLIT` in `features/download/source/hydrate.ts`). One shared rule for all, and a check with a value that holds a comma.
- [ ] **The phone's wait on opening, on mobile data.** The app counts the server as away when `/config` does not answer within 3 s on opening (`START_WAIT` in `api/away/index.ts`). Through Cloudflare on home Wi-Fi it answers well within that; to measure on the owner's phone on mobile data before changing it.

The Android app on Google Play, without ads. Start on the owner's word.

- [ ] **App bundle:** the release script in ametone-android also makes a signed `.aab`, with the existing signing key. The APK stays as it is.
- [ ] **Play version:** a build switch that leaves out Settings › Plugins and the sources that come from a server's plugins, apart from the Internet Archive. The APK keeps everything. To settle first: what Import shows there beside a server that has other plugins.
- [ ] **Privacy policy:** a short public page (GitHub Pages), linked in the app's Settings. The app sends nothing to us; say what goes to the user's own server.
- [ ] **Check the rules on accounts and encryption:** whether deleting an account has to be possible in the app (accounts live on the user's own server), and how to answer the form's question about encryption (plain `http` is allowed for home servers).
- [ ] **Store listing:** texts, screenshots (phone, from the demo library), banner and icon.
- [ ] **Answers for the console's forms:** data safety, content rating, audience, background playback with a short video.
- [ ] **Test server for reviewers:** openly licensed music and only the Internet Archive plugin.
- [ ] **Closed test:** at least 12 testers for 14 days in a row, then the request for the public release. The guide's Google Play link is checked when the page is live. A trademark check on "Ametone" before that.

## Performance Mode, Standalone and the phone as a remote

- [x] **Performance Mode**, in Settings › Display, this device only. A row of its own, first in Display, with a switch and a short description. No automatic mode: only the user turns it on or off. On: no Background, Rain or Ripples, Surfaces solid, no blur, no moving bars, no gliding or fading. What it overrides is greyed in place and comes back when it is off; Interface Size and Colour stay usable. Off until the user turns it on, on every device: the app never decides. The bars that stand still by themselves on a small device move under this switch; VIS-42 (Background and Rain start off there) stays as it is.
  - Not with it: `content-visibility: auto` on the rows. Measured on the TV with 480 tracks: Down 0.18 s instead of 0.23 s, but Left to the sidebar 4.9 s instead of 0.5 to 0.8 s.
- [x] **Standalone** is the new name of Play Separately, everywhere: the switch, "Plays separately" in Play On, the guide, the spec.
- [x] **The phone as a remote for a Standalone device.** Picking the device in Play On keeps the phone connected to it, and every control and every track pressed goes there, until it is disconnected. It ends when the player closes on either device (by hand, at the end of the list, after an hour without music) and when that device is off or its app closed; no toast. Shown in one place per screen, always in the player, with an × that disconnects in one press: the small player on a phone has a Disconnect button beside Pause, the full player and the computer's player the line "Controlling <device>" with ×, the bar at the bottom of a computer the same line as a chip. No pill under the top bar, no strip.
  - The control in the small player is a button with the cast icon and the word Disconnect; the full player, the computer's player and the bar have the line with the cast icon and an ×.
  - Tracks that are only on the phone never go there: greyed while connected, and left out of a list that is sent. Server playlists hold none, but Browse, albums, artists and Up Next can. The rest keeps its order, also with Shuffle (today the receiving device falls back to the list's plain order when a track is missing, `listOf` in `features/player/shared.ts`).
  - A song that is only on the phone cannot be sent: while it is in the player, the device is greyed in Play On, with the reason. Play On only exists with a song in the player.
  - Which song wins when the device is picked: music playing here moves there; paused here while the device plays, the device keeps its song and is controlled; paused on both, this player's song goes there and plays.
  - Closing the player on the controlling device closes it on the controlled one too. Disconnecting leaves the music there playing.

## Edit from the player, and pictures on the device

- [x] **A ⋮ in the player**, left of the sleep timer, in the full player (phone and computer) and in the computer's player beside the library, not in the small ones. It opens a short menu of its own about the playing track: a sheet on a phone, a menu on a computer. Not in it: Favorite (the heart is there), Share, Play Next, Add to Queue, Select. In it: Add To, Keep Offline, Go to Album (greyed without an album), Edit (only for those who may); Save File, Move to Unresolved and Delete stay in the lists' menu. No pencil: one tap must not leave the player. For a track of someone's link and an opened file the ⋮ is greyed.
- [x] **What Keep Offline says**, in the player's menu and the lists': Keep Offline while the track is not here or only an automatic copy; Don't Keep when the track itself is kept; "Kept with <list>", greyed, when only a kept list, album, artist or Favorites keeps it. No exceptions from a kept list. The guide says it in a sentence.
- [x] **Count the pictures of kept tracks** in Storage & Offline, with the tracks they belong to.
- [x] **Keep the lists' small picture** (96 px) of kept tracks too, so lists have pictures without the server.

## Fixes from the code review

- [x] **An offline copy is deleted only after an explicit "this is gone", never because an answer is missing.** Today a kept playlist the server fails to answer for counts as empty and its copies are deleted (`sync()` in `features/offline/sync.ts`, `resolveKept` in `plan.ts`), and one 404, from whatever answered, makes the app forget the kept playlist.
  - A finished copy goes only when it is no longer kept on this device by the user's own choice (Don't Keep, Clear, a smaller budget, Automatic Copies off), or when the server confirms it.
  - The server confirms a deleted playlist with two answers that agree: the playlist itself is not found, and the full list of playlists, answered by the same server (`server_id`), does not have it. A track left a playlist when the playlist's own answer no longer has it.
  - Any error, no answer, or two answers that do not agree: nothing finished is deleted and nothing is forgotten in that round, and it is asked again later.
  - Automatic copies: nothing finished is deleted while the server's lists of tracks and sizes do not agree (the `behind` check tests the server's own sizes, not this device's).
  - Guard: a kept playlist answered with 500, with a 404 while the list still has it, and really deleted. Copies stay in the first two and go in the third.

- [x] **A track whose file is on this device is never greyed out and always plays**, whatever the settings, the budget or the server say. Greyed only when it really cannot play: no file here and no way to get it.
  - Today "is it here" is read from what the plan wants (`byTrack` from `publish.ts`), not from the files: after a change of Offline Quality the other quality counts as missing, and without the server the budget can push stored tracks out (`tracksHere` in `here.ts`, `makePlan` in `plan.ts`).
  - To build: one answer for "is it here" from the files alone, in either quality, used wherever a track shows or is chosen (`TrackRow.tsx`, `playback.ts` `gone`, `listen.ts`, `useStoredIds.ts`, the marks, the kept lists' counts). The plan only decides what to download or remove.
  - Storage & Offline counts every stored file, also one waiting to be replaced.
  - Guard: server away with the quality changed, the budget full, Automatic Copies off, a kept list half downloaded; every row with a file plays.
- [x] **A track stored here plays at once when the server is slow or silent.** After another device played last, a press first asks the server to take the player over and waits up to 5 s for its answer (`takeOver` in `handover.ts`, `postShared`, PLY-52); measured 5.0 s of silence with a silent server, 0.07 s with a working one.
  - To build: a stored track waits at most 0.3 s for that answer, then plays here, and the takeover goes on behind it. When the server answers later, the other device stops; without an answer the last Play pressed wins, as today (PLY-52).
  - Guard: time from the press to the sound, stored track, with the server working, silent and gone, with and without another device playing: at most 0.5 s. `offline-start-check.mjs` allows 6 s today: the same limit there.

- [x] **A short hiccup of the connection goes unnoticed: one failure is never final.** Measured: a connection cut for 1 s shows Library Away and greys rows for 10 s, and a streamed track pressed meanwhile fails for good. PHN-34 covers only a server that is slow, not a connection that is cut.
  - **One rule: missed tries are counted, not seconds.** Every connection is tried again after 1, 2, 5 and 10 s, then every 10 s, from one shared schedule; the limits are computed from it. Any answer or sign of life starts the count from zero. Missed tries change what is shown, never what is kept, and everything recovers by itself, except starting sound that may no longer be wanted.
  - **Library Away** shows after 2 missed tries (about 3 s; at the first failure today, `ask()` and `goAway` in `api/away/index.ts`). What was pressed waits meanwhile, stored tracks play at once.
  - **How long it asks:** with the page on screen every 10 s for 5 minutes, then once a minute; in the background and not playing, not at all; at once when the page is opened again, the network is back, or Retry is pressed.
  - **A streamed track** pressed or playing during a dropout shows as loading, is tried by the schedule and goes on by itself; after 4 missed tries "Could not play this track", and that is final (`recoverOnce` in `recover.ts` tries once, at once).
  - **Control of a Standalone device** ends after 4 missed tries (about 20 s; 10 s today). A press that works and any answer of the device (`onControlled`) start the count again; today only a change of the device list stops it (`missing()` in `controlling.ts`). When the device is back, control goes on by itself, unless something was played here meanwhile (the memory used after a restart: `lastControlled`, `deviceSeen`).
  - Guard, one for all: the connection cut and the server silent for 1, 3, 8 and 15 s, while browsing, while a streamed and a stored track are pressed, and while controlling a device; and a device that comes back at the 5th try. Up to 3 s nothing shows; what recovers is back within 2 s of the next try.
- [x] **Whether a device is there is told from its signs of life; the stop message is only a shortcut.** Today a page left while playing, and the web client closed while playing, tell nobody: the others show it as playing for up to 45 s (the message is sent relative to the page's own address, and not at all once the page counts as disconnected: `pagehide` in `handover.ts`).
  - **The open connection** (`/playback/events`) is the main sign, also for the playing device: closed and not back within the 4 tries of the schedule (25 s), it shows as Not Answering (`_online` in `playback.py` waits for `SILENT_S` alone today).
  - **Expiry:** a connection that looks open but is silent counts as gone after 3 missed reports (45 s). Any request of the device is a sign of life; that it plays comes only from the player's reports.
  - **The stop message** goes to the server with the sign-in (`sendReport`), whenever this device was the one playing; the others show it as stopped within about 1 s.
  - **Forgotten after an hour:** a device that vanished while playing stays listed as not answering until the server restarts (`stale` in `snapshot` needs `playing` off, `_tick` never drops the active one). After an hour without a sign of life the room lets go of it (`STALE_S`).
  - A change of the server (restart). PLY-57 is updated with it.
  - Guard: closed tab, page left, web client closed, killed process, dropouts of 1, 3, 8 and 15 s (never Not Answering), behind a proxy too; the Android app swiped away and ended by the system, on Waydroid.

- [x] **The offline marks say what is true now, at once.**
  - "Downloading" and the pulse only while downloads can run. On mobile data with Wi-Fi Only every kept track pulses "Downloading for offline (0%)" today (`publish.ts` calls everything not stored "downloading"). Else the waiting mark there is: the amber arrow, still, with the reason: "Waiting for space", "Waiting for Wi-Fi", "Waiting for the server". The same on a list's Keep Offline button.
  - Settings › Storage & Offline says it in one line, for phones, which have no hover: "3 tracks wait for Wi-Fi".
  - A press on Keep Offline or Don't Keep changes the mark at once, from this device alone. Today it follows the next sync, which asks the server first: 0.3 s with a working server, still the old mark after 9 s with a silent one. The same after a change of a kept list, of Favorites (3 s today) or of the settings.
  - LIB-32 is updated with it.
  - Guard: marks on mobile data with Wi-Fi Only and with Any Network, on Wi-Fi, and with the server silent and gone; a mark follows a press within 0.1 s in each.

- [x] **Pictures arrive in the end, whatever failed on the way.** All reproduced in a test library.
  - **The player's picture stays blurry** after one failed request: the full picture is asked for once per track, again only after Library Away (`onError` and `SERVER_BACK_EVENT` in `PlayerCover.tsx`); pictures cut for 3 s as a track starts leave the 96 px one until the player is closed and opened. To build: ask again by the shared schedule (1, 2, 5, 10 s, then every 10 s while the player is on screen), and show this device's own copy as soon as it is stored, also when that happens while the track plays.
  - **One picture the server cannot give stops all the others from being stored** (`reconcilePictures` in `pictureStore.ts` returns at the first answer that is neither OK nor 404): skip it, store the rest, ask for it again at the next sync.
  - **A removed small picture stays in memory** until a restart (`setSmall` and `clearPictures` never revoke the address): revoke it when it goes.
  - Guard: a picture that fails for 3 s as a track starts is sharp within 2 s of the next try; one of three pictures always failing leaves the other two stored; no address opens after Clear.
- [x] **Downloads go on as soon as the server answers.** A server busy for some seconds at the start leaves kept tracks at "0 of 3" for up to 10 minutes: the sizes are asked for at a sync and then only at the 10-minute round (`need` and `round` in `sync.ts`). To build: ask again by the shared schedule. Guard: sizes failing for the first 9 s, everything is stored within 15 s after.

- [x] **A menu entry that cannot work is greyed, in its place.** Phone and computer.
  - **Edit** in the player's menu, for a track whose file the server cannot find (`track.missing`, ignored by `PlayerMenu.tsx`; the list's menu knows it): greyed until the file is found. The track still plays from this device's copy.
  - **Go to Album** for a phone track beside a server, when the server's library has no such album: greyed. With the album there it opens as now; Edit and Upload and Add To stay.
  - Guard: both entries in the player's menu, phone and computer, with and without the file or the album.

- [x] **Kept music never goes over the budget.** A new track whose size the server did not say counts as 0 and is downloaded (`makePlan` in `plan.ts`): 9.6 MB stored with a budget of 2 MB. To build: a track of unknown size is not downloaded; it waits, and its size is asked for by the shared schedule. Guard: a full budget and a new track while the sizes fail; nothing more is stored.
- [x] **A full budget shows in the bar, not in a box** (Settings › Storage & Offline, phone and computer the same).
  - While tracks wait for space the bar is filled to the end: Kept and Automatic keep their colours, the rest is the warning colour, and the "1.93 GB of 2.00 GB" above it takes the warning colour too. No warning box and no "Full".
  - The numbers under the bar stand in two even columns, name left and value right: Kept, Automatic, Budget Left, Waiting. All four are always there; Waiting is muted with "0 MB" while nothing waits. Nothing comes or goes with the state.
  - Guard: the same elements at the same places with and without waiting tracks, phone and computer.
- [x] **The Android app hears the server while its page sleeps, in every mode.** The WebView freezes a page that is hidden and silent for some minutes. Today only a Standalone device is woken, for a second every minute, also while it plays and after a change to the phone's own library (`setReachable`, `nudge`). A sleeping device that is not Standalone stays listed, does not answer Play On, and takes the music over when it wakes later.
  - Measured on a phone with Android 16, the app in the background: its network is cut after 6 s, for the native part too, and the page freezes after 60 s; the process runs on for at least 8 minutes. With the playback notification held (up to 30 minutes after a pause) or the app exempt from battery optimisation, the native part hears every message, the page still freezes after 60 s and gets them all at once when it wakes. Not measured: the battery cost, hours with the screen off, a TV.
  - Decided: no exemption and no switch. The phone is reachable while it plays and while the playback notification is held (up to 30 minutes after a pause); after that it shows as gone in Play On, and the app has to be opened first.
  - To build: while the notification is held and the page is hidden, the native part keeps a connection to the server, Standalone or not, and wakes the page only when something is for this device (a transfer, music sent to it, a press). Never with the phone's own library. The wake-up every minute goes.
  - Once Android ends or freezes the app, the device shows as gone by the rule for signs of life above.
  - A request that got no answer in time is over: a device that wakes later does not start it.
  - Guard: Play On, sent music and a press to a sleeping phone, Standalone and not; a request that is over starts nothing.
- [x] **Clean-up of the code, nothing visible changes** (each with the guards of what it touches):
  - one size formatter for `offline/keep.ts`, `library/listMeta.ts`, `library/saveToFolder.ts`; one of `fmtDur` and `fmtDuration`; one helper that opens an IndexedDB store (`pictureStore.ts`, `analysisStore.ts`); `trackKey` in place of its copies
  - unused: `useCurrentTrackId`, `useIsPlaying`, the re-export of `keptKey`
  - comments that say something wrong: `engine.ts` (one audio element), `handover.ts` (every 5 s), `keep.ts` (over the wrong function)
- [x] **Less wasted work, measured before and after:** `reconcileAnalyses` loads every stored analysis at each sync only to see that it exists; the pictures' total loads every picture; each row builds its menu while it is closed. Kept only where the numbers show a gain. Rows keep building their menu: opening a list of 600 tracks takes the same 105 ms of script either way.

## Look of the player and of Tinted

- [x] **No outline on the phone's full-screen player.** The sheet draws a 1 px line in the border colour along its top and sides (`rounded-t-ui-lg border border-b-0` of the library's drawer, `PlayerSheet.tsx`). It goes on this sheet only, in every surface: the rounded corners stay, other sheets and the fields keep their borders. The computer's full player has no line. Guard: no border on the open sheet, a field's border unchanged.
- [x] **Tinted colours the page's ground too, faintly** (`oklch(0.177 0.02 <hue>)`). The page's grey (`--color-bg`) and the moving background, which paints the same grey itself (`bg` in `useBackdropLoop.ts`), take a touch of the hue of Display › Colour, as dark as today, in every view. Your own background picture stays as it is.
- [x] **Rain is off by default** (`START` in `app/rain.ts`), and Ripples with it, since they need Steady rain. A stored choice stays; who never chose loses it. BDP-02, the guide and the README's pictures change with it.
- [x] **Lines in Settings › Display only between groups:** Background with the chosen look's options, Colour with its slider, Surfaces with Glass Darkness, Rain with Ripples. No line inside a group, phone and computer.
- [x] **A wider page on computers, the tabs in the middle.** The page grows to 96rem (`--shell-max-w`, 72rem today; the header's own `max-w-6xl` follows it). In the Library the sidebar and the player keep their widths and the list takes the room; Settings keeps its narrow column. The tabs stand in the middle of the window, the logo at the left, the account picture at the right, at the same place on every page. Phones and the header's compact forms stay as they are.
  - Look at Import, Stats and the guest page at the new width before it is done.
  - Guard: tabs centred at 1280, 1920 and 2560 px, with and without the account picture, never over the logo.
- [x] **Custom tags: one box per tag** (`CustomTagRows.tsx`), phone and computer the same: the name on the left, a thin line, the values, the × at the right end, all in one outlined box.
  - No empty second line: the field for the next value reserves 96 px (`min-w-24` in the library's TagInput) and wraps when they do not fit. While it has no focus and there are values it takes no room.
  - The name is as tall as its values and sits in the middle. The × is in the middle of the height too, like the name, always there, 32 px wide, quiet grey, brighter under the pointer; its touch area stays large.
  - The empty rows that fill the Metadata card look the same. Guard: row heights with one, several and long values, and an empty row.
- [x] **The phone's player fills the window at every Interface Size.** The library's bottom sheet stops at 42rem (`max-w-2xl`), so a computer at 200 % shows gaps at its sides. Guard: the open sheet as wide as the window at 100 to 200 %.
- [x] **Tinted reaches the parts that are still grey:** a row under the pointer (tracks, sidebar and every list built the same way), an entry of the Settings menu under it, empty covers, the empty part of storage bars, the round play buttons of the Ambience mixes. Set once, through the theme's colours (`--color-surface-hover`, `--color-surface-active`, `--color-secondary`, the sidebar's two), next to the page's ground. Guard: no grey ground left on Library, Import, Stats and Settings with Tinted on.
- [x] **The knobs of sliders follow the finger.** Settings' sliders with coarse steps (Reaction, Glass Darkness, Position, Spread, Height, Blur, Dim, Darkness, Fade, Corners) jump up to 14 px at a time: they follow the pointer and settle on the step when let go (`snap="release"`), as in Import. Sliders that count things (lines, curtains, beams, bars) keep their whole steps.
  - The effect changes live while dragging. The Custom colour slider restyles the whole page at each step (38 ms on a fast computer, 176 ms at a quarter of its speed): the knob moves at once, the page's colour follows at most about 10 times a second and always ends on the last value.
  - Look at the other sliders of the app (Import's effects, Zoom, volume) for the same jumps.
  - Guard: the knob within 2 px of the pointer over a whole drag, no frame over 50 ms on the colour slider.

## Settings

- [x] **A simpler Backup row** (Settings › Library on the phone, `settings/PhoneLibrarySection.tsx`). In view: "Playlists, Favorites, plays and tag edits." Behind an (i): a file you can restore here or on another phone, the music is not in it, Android also keeps its own copy. On a device without file pickers the buttons stay greyed in place and the reason stays in view (PHN-39).

## Larger text on a phone

The app follows the phone's Font Size (`app/fontScale.ts`) and stays that way; what breaks at a larger size is fixed.

- [x] **Browse's open grid keeps at least 3 columns on a phone.** The covers are a fixed 6rem (`browse/BrowseGrid.tsx`): on a 366 px wide phone at 115 % three need 359 px and get 339, so 2 are shown with a wide gap. The covers shrink a little to fit, the text keeps its size.
- [x] **A muted text beside a title never leaves its card.** Seen in Stats: Added per Month and Time to First Sound. Cause: `glass.css` gives every `.truncate` `overflow: clip`, and such a text in a flex row no longer shrinks. Fix it in that rule (`min-width: 0`), so for every row built this way. In Stats' cards the note goes under the title when both do not fit side by side.
- [x] **Stats' own words are not cut.** At 115 % on 366 px: Time Listened, its value and change, Different Tracks and "of 32 in the library". Shorter words, the same on phone and computer: Listened, Tracks, "of 32", no "more" or "less" beside the arrow; on a phone the number is a little smaller. Only names (tracks, artists, albums) may end in "…".
- [x] **Guard:** Browse, Stats, Library, Import and Settings at 360 to 412 px and 100, 115 and 130 %: nothing past its card, no label of ours cut, 3 columns in Browse.

## Import and idle stop

Everything new here and in Study follows the theme: Surfaces (Solid, Frosted, Clear, Tinted), Colour (Native, Cover, RGB, Custom), your own background, Performance Mode and Font Size. Tokens only, no colours of its own; the surface guards cover the island and Study.



- [x] **A link in Import finds its source by itself.** Also with This Phone picked: it goes to the server, and the picker moves to its source. Without a source a message says what links need.
- [x] **Links shared to the Android app open in Import**, as if pasted, with "Import to Ametone" among the share sheet's suggestions. Unsaved work in Import is asked about first ("Discard your changes?"). No "Open in" for other sites' links.

## Study

Built with the simplest answer where nothing was drawn (docs/spec/study.md); to be confirmed or changed: the look of the station search, the goal set by a tap on it, the late bell on a locked phone, an opened song in Import, how a phone stops a session, the Library's panel, no server and a TV.

- [x] **At most 8 rounds.** 12 are wider than their row on a phone. A higher saved number becomes 8.
- [x] **One player layout, shared by Study and the library's full player** (one component; its own width decides the shape). From the top: the cover or the time, the name, the line, a row of five, the footer.
  - Narrow: a column. Wide (the full player, Study on a computer, a phone held sideways): the line over the full width, the footer's buttons in the corners beside the row, all at the bottom edge; the cover takes the freed room. Up Next ends above that bar, so its button stays free.
  - The library's small player on a computer and the player on a phone look as they do today; Study's picture in its tab stays as large as it is.
  - Study's row: Stop, Previous, Play, Next, Break. Footer: the pencil (Focus, Break, Rounds) and the picture at the left, full screen at the right, all the size of the player's buttons. The rounds line only shows progress. A press above the controls opens the big view. Pencil and picture stay during a session; what needs a session is greyed out without one.
- [x] **Study and the library do not mix.** Replaces STY-31 to STY-34 where they differ.
  - Start pauses whatever plays (library, Import, Background Sound) without asking. None is silence: no music and no Background Sound.
  - One island, and it always belongs to one side. It changes its content in place, without going away and coming back:
    - No session: the library's, in the Study tab too, playing or paused.
    - Start: the song pauses and the island becomes Study's, on every tab, also in breaks and while paused.
    - Stop, or the last round's end: the library's again, with the song paused at the same second. Without a song there is no island.
    - End Session in the question: the library's, with the pressed song playing.
    - A sound tried in Study's lists without a session: the island stays the library's, paused meanwhile; the song goes on as the list closes.
    - A song open in Import: Import's (it holds Cancel and Save), then back to whose it was. Opening it does not end or pause the session; playing it asks.
  - Every tab can be used during a session; leaving the Study tab asks nothing. When something else is about to play, "End the session?" asks (Keep Studying, End Session): End Session ends it and plays what was pressed, Keep Studying changes nothing.
  - Stop ends the session at once.
- [x] **A break pauses Study's sound**, and the next round starts on time on a locked phone: the service keeps the phone awake during a session and wakes the page as a round or break ends.
- [x] **A shorter question.** "End the session?" and "14:12 is left in this round." (in a break "in this break"), nothing else.
- [x] **The session in the notification.** One entry, the one the music has, changed for Study; on a computer the same in the system's media entry (GNOME: picture, two lines, three buttons).
  - In a round "Focus · Round 2 of 4" and "Until 15:20 · Rainy Night", in a break "Break" and "Until 15:25 · Next: round 3", paused "Paused · Round 2 of 4" and "14:12 left"; Study's picture; on Android a bar through the round. Also with None.
  - Android: the session counts as playing in rounds and breaks, so the app is held for all of it, also with None (nothing holds it there today).
  - Computer: the entry stays through silence and while paused, as long as the silent sound is longer than 5 s (tried with 10 s).
  - Buttons: Previous, Pause, Next; Pause pauses the timer and the sound, a headset's too. A tap opens Study.
- [x] **Header without the account's picture, on phones the tab names under their icons.** All names show on every phone width, at today's header height; no line after the logo. The account stays in Settings. Changes SET-22 and VIS-43.

Left out, not decided: a line "What are you working on?" with subjects, and rounds as long as a playlist.

## Later

Ideas kept for later. Not started until the owner says so.

- **Sharing Stats:** a section (Listening, Study) as one picture for its range, with Save Image, Copy Image and on a phone Share (the Android app's own share sends only a title and a link today); and a link to the Stats page, without Storage. The drawn picture was turned down for its look: new mockups first.
- **Recovery after a cut-off start on every device:** today only low-memory devices start without effects after a start that was cut off within 20 seconds (`app/lowMemory.ts`). Wanted only if Clear or another heavy look comes to phones.
- **Edge Light**, a fourth glass style: dark smoked glass with a thin light along its rim in the accent colour. Open: what is lit and what is not (player, selected rows, search, menus); the header only along its lower edge, because the top of a screen may cut it off.
- **More source plugins:** a link resolver through song.link (Spotify, Apple Music, Deezer, Tidal, YouTube Music), Bandcamp, SoundCloud. Not podcasts.
- **Metadata search:** a new plugin kind that fills and fixes details: MusicBrainz (free, no key, one request a second), AcoustID fingerprints (free key for non-commercial use, needs `fpcalc`), lyrics from LRCLIB. It is also where Genre would come from, since no link source names one: for new tracks in the import queue and for those already in the library. First check how many songs of a real playlist get a sensible genre. Later perhaps recognising a song that plays nearby, which needs a recognition service such as AudD or ACRCloud.
- **Upload progress:** files picked in This Phone search and Upload to Server show nothing until the end, Choose Files or Folder only a spinner. Idea: a pill in the toast's style under the top bar, apart from toasts (they leave after 3 s): a ring with "12 of 80", opened by a tap (the current file, Stop), "Waiting for the server", and "3 files not imported" with Try Again. Mockups first: that pill, a ring around the Import icon, or a line under the top bar. Open: whether uploads survive a locked screen.
- **Home screen widget** on Android: cover, title, Previous, Play, Next. Designed, set aside by decision.
- **System tray for the desktop app:** see Keep Playing When Closed under Open.
- **Invite links** for new accounts, instead of the admin setting a first password.
- **Jellyfin, Subsonic or Navidrome as a library source.** Open: how details map onto theirs (several values in a field, own tags, cut ranges), and whether edits are written back.
- **A format stamp on the library**, so an older server does not open a newer library.
- **Open with Ametone on a computer:** desktop file associations. A double-click plays the file once.
- **Language packs:** every text in a catalog extracted from the code (a tool such as Lingui), a translated copy per language, server and Android messages sent as codes, plurals and dates per language, the text checks on every language. A plan for approval before any code.
- **Desktop app as a home server:** a fixed port on the home network, sign-in on, its address or a pairing code shown, the computer kept awake, a tray icon, a guide page. About 3 to 5 days.
- **archive.org links and the editor flash:** the address does not tell a concert from a single recording, so a concert's link still shows the editor for a moment before its list. Idea: such links wait in the search with loading rows until the answer is in.
- **Screen readers and keyboard, the hidden parts.** Nothing changes on screen. Headings only screen readers hear (Import, Library, the full player), and Settings, Stats and a Shared list's page going from h1 straight to h3; one tab stop to the Library (not the logo and a hidden "Ametone" link); a stop button on a phone only screen readers hear, since closing is a swipe; the sleep button not announced as a toggle; the mini bar hidden from screen readers behind the open phone player sheet (two Pause buttons today); a name for Browse's "+" tab ("Add a Custom Tag Tab") and a "Custom Tags" heading in its menu.
- **New Playlist without a height jump:** switching Manual to Dynamic grows the dialog from 256 to 610 px, which LIB-24 says it should not. A fixed height leaves Manual mostly empty and was turned down; an animation of the change may be the way.
- **Long lists from a link:** progress and Stop for a long import, and the list kept after one of its tracks is opened.
- **A switch per person for saving tracks as files**, only if it is ever needed (today everyone with an account may).
- **Playback that stopped after a pause** with Background Sound on (once on the desktop, once on a phone after about 2 minutes). Not reproduced. Lead: the track had just been hearted, so its offline copy was made while it played and later requests went to the offline worker. No log or self-check is wanted.
