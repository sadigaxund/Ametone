# Plan

What is agreed and not built yet. Build from the top, tick an item in the commit that builds it, and drop it at the next release (the changelog and git keep what was done). Agreed behaviour goes into `docs/spec/` as it is built.

## Open

- [x] The player while the server is away, and after it restarted (PLY-44, PLY-45):
  - While the server is away every player control works on this device at once (play, seek, next, shuffle, repeat, queue), on the desktop and in the Android app.
  - Play goes on from the position on screen, also when another device played the track and the restarted server forgot it.
  - One press is enough after a server restart.
  - A connection with nothing heard for about 40 seconds counts as dead, and the app keeps trying to connect again until the server is back.
  - The exception to PLY-45: while the server is away two devices may play at once. When it is back, the one where Play was pressed last goes on and the other stops.
- [ ] Play Separately (PLY-46), a switch per device in Settings › Playback, off by default:
  - (i): "Gives this device its own player. Use it when several people share one account, for example on a TV at home or in a car: each plays their own music and nobody gets cut off. Playlists and Favorites stay shared, and listening still counts in your stats."
  - On: play, skip, seek, shuffle, the queue and closing the player act on this device only. Its listening counts in the account's stats.
  - Fully separate: the device is in no other device's list and has no list button of its own; no music is moved to or from it. To send music to it, its switch is turned off. Devices with the switch off keep today's device list.
  - Switched on while playing: the music goes on in its own player. Switched off: it joins the shared player, and takes it over if it is playing.
  - Older apps keep working. Hidden on a server without it and in the phone's own library.
- [ ] Unresolved, made simple (changes LIB-49, LIB-50, IMP-06, IMP-58):
  - A track without a title gets its file name, without the extension, as its title, on every import and scan. The whole name, never split into artist and title. An existing title or artist is never changed.
  - Two actions only, for one track or several: Resolve (out of Unresolved as it is) and Review (the editor, one after another). Resolve replaces Add as They Are, and Fill In From File Names goes. The header's button is Resolve All.
  - A tap on a track in Unresolved plays it. The heart's place holds a Review button that opens that track in the editor.
  - Move to Unresolved, in a track's menu and in the selection's Actions, for those who may edit.
  - Fix: an edit that changes nothing does not take a track out of Unresolved in the Android app and the desktop app on a server (the row leaves and comes back). `merge.merge_edit` drops the unchanged details and `library_patch` then skips the edit. Review and Save is affected too.
  - The three choices of every import (the review of several files, This Phone, plugin results, a new Music Folder) become Add, Review, Review Later.
- [ ] Open with Ametone on Android:
  - The app is offered for audio files. The file plays at once in the full player over the Library. Nothing is saved, and a file that is already in the Music Folder plays as that track. No folder view.
  - No Add to Library and no new menu: for such a file the heart's place in the full player holds an Import button that opens it in Import.
- [ ] Import's playback on a phone with the app in the background: it pauses when the app leaves the screen or the screen turns off, and stays at its place. Computers stay as they are.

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
