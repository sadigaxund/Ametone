# Plan

What is agreed and not built yet. Build from the top, tick an item in the commit that builds it, and drop it at the next release (the changelog and git keep what was done). Agreed behaviour goes into `docs/spec/` as it is built.

## Open

- [ ] **Plugins from `AMETONE_PLUGINS` can be updated.** Settings says "Change the version in AMETONE_PLUGINS to update" and offers no button, but a changed version there is not installed either: the start only looks whether each plugin is there (`startup` in `backend/ametone/plugins.py`), and an address without a version has none to change. To build: a plugin whose address or name has no version gets the Update button like one added in Settings, and the server remembers the release picked, also through restarts and later builds. One that names a version stays on it, Settings says so, and a changed version is installed at the next start. With it: a guard for both, SET-30, SRV-11 and the plugins page of the guide.
- [ ] **A link to several tracks does not flash the editor.** Every pasted link opens the editor at once (`runSearch` in `frontend/src/features/download/source/actions.ts`, IMP-70), and one to several goes back to the search when its list arrives. To build: a plugin tells from the address alone, without a request, that a link names a list (an optional call beside `items`); the search then stays and shows loading rows until the tracks are in. A link to one track opens the editor at once as before, and so does a link whose address does not tell (see Later). With it: IMP-68, IMP-70, the guard `link-list-check.mjs`.
- [ ] **An import queue on the server.** Add and Review Later on several results are worked through by the page, one after another (`importLinks` in `frontend/src/features/download/source/importLinks.ts`): a page that is reloaded or closed leaves the rest out, and failures are only counted in a toast at the end. Wanted: the page sends the whole list once and the server does the rest. To build:
  - The queue is kept on disk and goes on after a restart. An item already waiting or already in the library is not taken twice, so sending a list again is harmless.
  - Each track shows in the library as soon as it is in. A failed one is tried again by itself a few times, then listed with its reason and Try Again.
  - Progress: a pill in the toast's shape and place ("Importing 4 of 10", a ring), which stays until all is done and opens a list by a tap: the track coming in now, those waiting, the failed ones with their reason and Try Again, and Stop. The list is a sheet on a phone and a small panel on a computer, not a library view. The look is open: mockups for phone and computer when this item starts, before any code. The same pill can serve Upload progress (Later).
  - On a server without a library the server keeps the finished files for a while, and the app takes them into the Music Folder when it is open.
  - Skip and Cancel in a review use the same queue. An older server keeps today's way.
  - A track that cannot be found in any source is told apart from a failed download: it is not tried again by itself, and its reason in the list says so in our own words (today the real reason is only in the server's log, and the page says "could not be added" for 3 seconds when all are done).
- [ ] **Better matches for links whose audio comes from another source.** The links' plugin asks the video source for 8 results and takes one within 8 seconds of the right length (`best_match`); the artist is not compared, and a song whose album version is not among the 8 is not found. Proposed, not agreed yet: the video plugin offers a song search (YouTube Music's song results, the album versions), asked first; today's search stays as the fallback, with the artist compared. Only plugin files change.
- [ ] **All details a link's source knows are filled in.** The editor (`hydrate.ts`) and the import of several results (`importLinks.ts`) take only title, author and the year of `upload_date`. To build, in both places and in the import queue alike:
  - **Artists:** a plugin may answer `artists` as a list, used as it is. A text is never split at commas, names hold them ("Earth, Wind & Fire"). Without the list, `author` stays one artist as today.
  - **Album:** plugins answer it already, Ametone drops it.
  - **Year** stays the year of `upload_date`.
  - **Track number**, an optional answer, into the Track tag. **Genre** stays empty: Ametone reads none from a link, and no source names one reliably.
  - The plugins: the links' one takes artists from the embedded player, album and track number from the page; the video one takes artists and album where a music track names them, a plain video keeps its channel name; both archive.org ones answer all creators, not only the first, and the track number.
  - **The same track again.** Names and ids come from title, album and artist, so a track imported before would come in a second time under its fuller name. An import of several leaves a source item alone when the library has it whole (not only a cut of it), compared by the link's item, so the same song from two sources is two tracks. A second copy on purpose is made in the editor, as today.
  - With it: the guide's Writing a Plugin page, `docs/spec/import.md`, a guard with a stand-in plugin, new plugin versions.

## Later

Ideas kept for later. Not started until the owner says so.

- **More source plugins:** a link resolver through song.link (Spotify, Apple Music, Deezer, Tidal, YouTube Music), Bandcamp, SoundCloud. Not podcasts.
- **Metadata search:** a new plugin kind that fills and fixes details: MusicBrainz (free, no key, one request a second), AcoustID fingerprints (free key for non-commercial use, needs `fpcalc`), lyrics from LRCLIB. Later perhaps recognising a song that plays nearby, which needs a recognition service such as AudD or ACRCloud.
- **Play Store:** deferred. Needed: an app bundle (`.aab`) from the release script, a privacy policy page linked in the app, the listing (texts, screenshots, banner), a background playback video, a test server for reviewers with openly licensed music and only the Internet Archive plugin, the Play Console forms, the existing signing key uploaded before the first release, a closed test with at least 12 testers for 14 days, and a trademark check on "Ametone" first. Open: what is free and what is paid.
- **Upload progress:** files picked in This Phone search and Upload to Server show nothing until the end, Choose Files or Folder only a spinner. Idea: a pill in the toast's style under the top bar, apart from toasts (they leave after 3 s): a ring with "12 of 80", opened by a tap (the current file, Stop), "Waiting for the server", and "3 files not imported" with Try Again. Mockups first: that pill, a ring around the Import icon, or a line under the top bar. Open: whether uploads survive a locked screen.
- **Home screen widget** on Android: cover, title, Previous, Play, Next.
- **System tray for the desktop app:** closing the window keeps the music playing, the icon offers Show, Play or Pause, Next and Quit; a switch, off by default. On a desktop that shows no tray icons closing still quits.
- **Invite links** for new accounts, instead of the admin setting a first password.
- **Jellyfin, Subsonic or Navidrome as a library source.** Open: how details map onto theirs (several values in a field, own tags, cut ranges), and whether edits are written back.
- **A format stamp on the library**, so an older server does not open a newer library.
- **Open with Ametone on a computer:** desktop file associations. A double-click plays the file once.
- **Language packs:** every text in a catalog extracted from the code (a tool such as Lingui), a translated copy per language, server and Android messages sent as codes, plurals and dates per language, the text checks on every language. A plan for approval before any code.
- **Desktop app as a home server:** a fixed port on the home network, sign-in on, its address or a pairing code shown, the computer kept awake, a tray icon, a guide page. About 3 to 5 days.
- **archive.org links and the editor flash:** the address does not tell a concert from a single recording, so a concert's link still shows the editor for a moment before its list. Idea: such links wait in the search with loading rows until the answer is in.
- **Long lists from a link:** progress and Stop for a long import, and the list kept after one of its tracks is opened.
- **A switch per person for saving tracks as files**, only if it is ever needed (today everyone with an account may).
- **Playback that stopped after a pause** with Background Sound on (once on the desktop, once on a phone after about 2 minutes). Not reproduced. Lead: the track had just been hearted, so its offline copy was made while it played and later requests went to the offline worker. No log or self-check is wanted.
