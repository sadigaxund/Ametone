# Plan

What is agreed and not built yet. Build from the top, tick an item in the commit that builds it, and drop it at the next release (the changelog and git keep what was done). Agreed behaviour goes into `docs/spec/` as it is built.

## Open

- [ ] **The whole list comes back after a restart of the app.** When the app is closed or the system ends it, the next start brings back only the track (`features/player/restore.ts`), so Next does nothing, Previous only starts the track again, and the one-track list replaces the real one on the server for every device. To build: the list, its order and the place in it, Up Next, Shuffle, Repeat and the list's name come back with the track, also without the server and in the phone's own library, and a restored player never overwrites the server's list with less than it had. With it: a guard that starts the page again as the same device and checks Next, Previous, Pause and Play, and the rule in `docs/spec/player.md`.
- [ ] **The silence Trim slider never changes a cut that was set by hand.** Moving it in Output on a track with a cut, also there and back, sets the cut to the silence edges of the whole file (`updateSilenceVisualization` in `features/download/preview/controller.ts`), and Save would then lose the cut. To build: a cut the user set, or the one a track was opened with, stays; only handles nobody moved follow the silence. The same in Import and in the editor, with a guard.
- [ ] **A slow answer is not a server that is gone.** In the apps a read that takes over 15 s switches the whole app to away (`api/client.ts`, `api/away/index.ts`), though the server answers everything else. The preview meets it: its first play makes the server fetch the track from the source. To build: before going away the app asks the server's `/config`; when that answers, only the slow request fails. The preview's first play waits as long as the fetch takes, its button shows that it is loading, and a second press cancels. Guard: a slow preview with the rest of the server fine.
- [ ] **A track moved to the Trash leaves the editor.** With unsaved changes in the editor, deleting that track and editing another asks "Discard your changes?" about the deleted one. To build: moving a track to the Trash (its menu, a selection, another device) ends its edit without a question; NAV-6 says so.
- [ ] **Unresolved tracks offer only what makes sense for them.** No Favorite (menu, sheet, and the player while such a track plays), Share, Add To or Keep Offline; Resolve, Review, Play Next, Add to Queue, Save File, Save to Music Folder and Delete stay. Sharing Favorites, a playlist or a group leaves them out, and a Shared list that already holds one hides it from guests until it is resolved, then it is back at its place. The server refuses them too, not only the page. Rules: LIB-50, LIB-64, the sharing rules and the guide.

## Later

Ideas kept for later. Not started until the owner says so.

- **More source plugins:** a link resolver through song.link (Spotify, Apple Music, Deezer, Tidal, YouTube Music), Bandcamp, SoundCloud. Not podcasts.
- **Metadata search:** a new plugin kind that fills and fixes details: MusicBrainz (free, no key, one request a second), AcoustID fingerprints (free key for non-commercial use, needs `fpcalc`), lyrics from LRCLIB. Later perhaps recognising a song that plays nearby, which needs a recognition service such as AudD or ACRCloud.
- **Play Store:** deferred. Needed: an app bundle (`.aab`) from the release script, a privacy policy page linked in the app, the listing (texts, screenshots, banner), a background playback video, a test server for reviewers with openly licensed music and only the Internet Archive plugin, the Play Console forms, the existing signing key uploaded before the first release, a closed test with at least 12 testers for 14 days, and a trademark check on "Ametone" first. Open: what is free and what is paid.
- **Home screen widget** on Android.
- **Invite links** for new accounts, instead of the admin setting a first password.
- **Jellyfin, Subsonic or Navidrome as a library source.** Open: how details map onto theirs (several values in a field, own tags, cut ranges), and whether edits are written back.
- **A format stamp on the library**, so an older server does not open a newer library.
- **Open with Ametone on a computer:** desktop file associations. A double-click plays the file once.
- **Language packs:** every text in a catalog extracted from the code (a tool such as Lingui), a translated copy per language, server and Android messages sent as codes, plurals and dates per language, the text checks on every language. A plan for approval before any code.
- **Desktop app as a home server:** a fixed port on the home network, sign-in on, its address or a pairing code shown, the computer kept awake, a tray icon, a guide page. About 3 to 5 days.
- **Playlist and album links in the plugins that open single links only.** Nothing to change in Ametone for that, but worth adding with it: a private list refused in words, "First 500 of 820 tracks" when a list is cut, progress and Stop for a long import, and the list kept after one of its tracks is opened. A link to one item in a list opens the item and offers Show Whole Playlist (proposed).
- **A switch per person for saving tracks as files**, only if it is ever needed (today everyone with an account may).
- **Playback that stopped after a pause** with Background Sound on (once on the desktop, once on a phone after about 2 minutes). Not reproduced. Lead: the track had just been hearted, so its offline copy was made while it played and later requests went to the offline worker. No log or self-check is wanted.
