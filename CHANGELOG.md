# Changelog

All notable changes to Ametone are documented here. The project was called Youtify up to 3.3.0.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Releases are cut by pushing a `vX.Y.Z` git tag, which builds and publishes the
Docker image (`sakhund/ametone:<version>` + `:latest`).

## [Unreleased]

## [2026.12.30] - 2026-12-27

### Added
- Adjust: choose which part of a picture shows, by dragging and zooming. For covers, playlists, Browse groups, Shared lists and your photo; the whole picture is kept, so it can be adjusted again.

### Changed
- Search Details is much faster, shows results as each source answers, and keeps them and your choices while the song is open in Import or the editor.
- Import looks at what a file really is. WebM audio named .mp3, which could hold no cover, comes in as its own kind of file with the same sound.
- Phone: in a song's menu, a song kept with a list shows the list's name small under Kept with. A long name no longer stretches the row.

### Fixed
- Phone: the player, Study and every menu follow a quick swipe down without a short stop.
- A track without a picture no longer flashes the browser's broken-picture mark in the player.
- Search and History are the same height, so the window no longer moves when you switch between them.
- After the server is updated, an open app or page shows the new features by itself. Until now they stayed hidden until the app was closed and opened again.
- Phone: Add To no longer closes by itself right after it opens.
- Phone: with many playlists, Add To scrolls instead of squeezing its rows together.

### Upgrading
- Nothing to do beyond updating. An app that was open while the server moved to 2026.12.29 shows Search Details, History and New Genre after it is closed and opened once.

## [2026.12.29] - 2026-12-27

### Added
- Search Details: finds a song's cover, album, year, genres, composer and more in MusicBrainz, Cover Art Archive and Wikidata. On the Metadata card, in a song's menu, and for many songs at once; nothing is saved before you say so.
- History: a track's last 10 saves with old and new values, and an arrow to bring a value back.
- Desktop app: Keep Playing When Closed (Settings › Playback). Closing the window hides it, and Ametone's icon in the system bar opens a small player.
- Browse: New Genre, New Artist, New Album and New <tag> make a group before it has tracks, with a picture if you like. An empty group is dimmed and goes with Remove from Browse.
- A Browse group's menu has everything its page has: Play, Shuffle, Keep Offline, Pin, Change Image and Share.
- Phone: Play, Shuffle, Add Tracks, Reorder and Share in a playlist's menu in the sidebar.

### Changed
- Phone: every menu is one sheet, with the frequent buttons at the bottom under the thumb, the others as boxes and the delete button at the top right.
- Pinned groups come first in Browse, in the sidebar's order, and glide to their place when pinned or unpinned.
- Computer: Keep Offline, Save File and Move to Unresolved are under More in a song's menu.
- Removing your photo, or a link from Shared with Me, asks first.

### Fixed
- Desktop app with a library on another server: the preview plays again while you edit a library track, with its loudness bars and Trim.
- Desktop app with a library on another server: files over 90 MB can be added to the library.
- Pictures no longer stay empty now and then when a page opens many at once.
- Changing the effects or the cut of an MP3 no longer removes its cover, title and other tags from the file when the track has a year.
- Edits of MP3 and WAV tracks with a year reach the file again. Files that missed them get their details at the next start; the library itself had them all along.
- An edit no longer sorts the artists, albums and genres you did not touch.
- When the tags cannot be written into a file with new effects, the old file stays as it was.
- A track without a picture no longer blinks in the player, and its picture is no longer asked for again and again.
- Browse groups and lists on shared pages: a track without a picture shows its icon at once instead of blinking on the way back.
- Browse: No Album, No Artist, No Genre and No Year show their icon instead of the picture of some track.
- A custom tag's value with a comma in it stays one value in Browse, the suggestions, Batch Edit and Shared lists.
- Batch Edit keeps the order of artists, albums and genres, and the separator of custom tags.
- Android app: a phone call and another music app now also pause Background Sound, Study's Ambience and Import's preview. After a call they go on.
- A song paused by a call no longer brings in Background Sound.
- Ticked boxes are in the accent colour on every surface, not only on Solid.
- Phone: an audio file opened with Ametone shows its player also while a song is open in Import or a Study session runs.
- The faded edge of rows that scroll sideways grows with the scrolling instead of appearing at once.

### Upgrading
- Update the server first: Search Details, History and groups without tracks need it. The Android and desktop apps follow in any order.

## [2026.12.28] - 2026-12-26

### Changed
- Study has the player's layout: the sound's name, the rounds, a row with Stop, Previous, Play, Next and Break, and under it a pencil for the lengths, the picture and full screen. A tap on the time opens the big view.
- Computer: the full player has a larger cover, the seek bar runs over the whole width, and the buttons are along the bottom edge.
- Study and other music no longer mix. You can use every tab during a session; when you play something else, Ametone asks whether to end it. None is silence.
- A break in Study pauses the sound, and the next round brings it back.
- A study session is in the phone's notification and on its lock screen, and in a computer's media entry: the round, when it ends, and your picture. Pause there or on a headset pauses the timer too.
- Study: at most 8 rounds, so they fit on a phone.
- The header shows the name of every tab on a phone too, under its icon. Your account's picture is no longer in the header, only in Settings › Account.

### Fixed
- Android: with the screen locked and no sound, Study's rounds, breaks and bell come on time.
- The header no longer shows icons alone for a moment while the page loads.
- A page opened on Study, Stats or Settings shows what another device plays, and can take it over.

## [2026.12.27] - 2026-12-26

### Upgrading
- Update the server and restart it: the time studied is kept there.

### Added
- Study, a new tab: a timer with rounds and breaks over a picture, with internet radio, a playlist or Ambience as its sound. Start pauses your music, and your song is back at the same second when you are done. Five radio stations come with it, and a search finds more. Today and This Week show how long you studied.
- Stats: a Study section with the time studied, rounds, days in a row, your longest day, every day of the year and the hours. The time is kept on the server per account, so it adds up over your devices.
- Settings › Playback › Stop When Idle For: for when you fall asleep without a sleep timer. After 1 to 4 hours without a touch the music fades out and the page goes black. Off until you pick a time.
- The desktop app shows your account's picture in the header, at the far right.
- Android: share a link from another app to Ametone and it opens in Import, as if pasted. With a song still open there it asks first. "Import to Ametone" can also show among the share sheet's suggestions, when Android picks it.

### Changed
- A press on your picture in the header opens Settings › Account at once, with no menu between. Sign Out is there.
- Settings: only the switch itself reacts to a press, not the text beside it.
- Settings › Storage & Offline: the four numbers take the whole width of the card.
- Stats: the sections are Listening, Study, Shared, Library, Storage. More under the stories is as large as one part of the range selector.
- A list someone shared with you: Save is an icon beside the heart.
- Computer: the player is a floating island as wide as the page, in place of the strip along the bottom. It lies over the page and moves nothing.
- Every page ends with the same small gap above the player, on phone and computer.
- Import: Metadata comes before Audio Effects. While a song is open, the island is that song's: its cover plays the preview, beside Advanced, New and Save. On a phone it slides away as you scroll down and is always there at the end of the page.
- Import: Save says Save until you press it, then counts from 0, then says Saved, or Try Again.
- Import: opening a song, or the pencil on a library track, pauses the music.
- Import: on a phone the file name is a field of the Metadata card. A long one fades out and glides once to its end.
- Import: Delete After Import is in Advanced.
- All tags look the same, and a long tag name wraps to a second line in place of being cut.

### Fixed
- Import in the Android app: a link typed while This Phone was picked searched the phone and found nothing. It now goes to its source, and the source picker moves there.
- Import on a phone: the source picker's buttons fill the row again.
- Import: Save showed "50%" on a phone before it was pressed.
- Computer: opening a menu or a dialog moved the header, the island and the player panel a little to the right.
- Selectors such as Week, Month, Year, All: the chosen part had a shadow that made it look lower than it is.
- Problems with writing tags and covers are in the server's log now, and so in the desktop app's log file.

## [2026.12.26] - 2026-12-25

### Changed
- Stats: shorter words on the number cards (Listened, Tracks), the same on phone and computer.
- Phone: Settings › Library › Backup is one line, with the rest behind an (i).

### Fixed
- With a larger Font Size on the phone, Browse's grid fell to two columns. It keeps three.
- With a larger Font Size on the phone, words and numbers in Stats were cut or ran out of their card.

## [2026.12.25] - 2026-12-25

### Changed
- The page is wider on a computer: the Library's list takes the new room. The tabs stand in the middle of the window.
- Custom tags: one box per tag, with no empty line under the values. The × is inside the box and takes less room.
- Rain and Ripples are off until you turn them on. If you chose one before, it stays.
- Settings › Display: lines only between subjects, not between a choice and its own options.
- Sliders in Settings follow the pointer in place of jumping from step to step. Hue no longer lags.
- Tinted reaches what was still grey: rows and Settings menu entries under the pointer, the play buttons of the Ambience mixes.

### Fixed
- The full-screen player had gaps at both sides with a large Interface Size on a computer.

## [2026.12.24] - 2026-12-25

### Upgrading
- Update the server and restart it: which devices are there is told by the server.

### Changed
- Surfaces: with Tinted, the page behind the panels takes a little of the colour too, in every view. Your own background picture stays as it is.
- The phone's full-screen player has no line around it any more.
- Storage & Offline: a full budget shows in the bar, which turns orange at its end, and in a Waiting number beside the others. The box with the warning is gone.
- The offline marks say what a track waits for (space, Wi-Fi or the server) and change at once when you press Keep Offline.

### Fixed
- A break of the connection of a few seconds goes unnoticed: no Library Away, and a track that was streaming or was pressed meanwhile goes on by itself. Before, one failed request was enough.
- A track that is on this device plays at once when the server is slow or silent, also after another device played last. It could take 5 seconds.
- Closing the app's page or tab while it plays shows on the other devices at once, not after up to 45 seconds. A device that vanished is forgotten after an hour.
- Controlling a Standalone device survives breaks of up to about 20 seconds, and goes on by itself when the device is back.
- A device that was asleep when music was sent to it does not start it later.
- Android app: Play On, sent music and presses reach a paused phone in the background, up to 30 minutes after the pause. After that it is gone from Play On instead of being listed and not answering.
- Offline copies are never deleted because the server failed to answer.
- A track that is on this device is never greyed out, also after a change of Offline Quality or the budget.
- Kept music no longer goes over the budget when the size of a new track is not known.
- Downloads go on within seconds after a server that was busy, not after up to 10 minutes.
- One picture the server cannot give no longer keeps the other kept tracks from having theirs, and a blurry picture in the player gets sharp by itself.
- The player's menu greys Edit when the track's file is not found, and Go to Album when the server does not have the album.

## [2026.12.23] - 2026-12-23

### Upgrading
- Update the server and restart it, then the Android app, also on a TV: the playback fixes are in the app. Controlling one device from another needs a server of 2026.12.22 or newer.

### Added
- A ⋮ in the player, left of the sleep timer: Add To, Keep Offline, Go to Album and Edit for the playing track.
- Lists show the pictures of tracks kept on this device also without the server.
- Android app: the Music Folder in Settings › Library says how much space it takes, and its list has a Size card beside a server too.

### Changed
- A track that is on this device because its playlist, album, artist or Favorites is kept says so in its menu ("Kept with …").
- Storage & Offline counts the pictures of the kept tracks too.

### Fixed
- Android app: Play on the headphones or the lock screen has sound again after a pause of several minutes. It showed as playing, silent, until the app was opened.
- Android app with Standalone on, such as a TV: it still answers the device that controls it after a pause of several minutes in the background.
- Starting without the server: the tracks kept on this device show and play at once. With Automatic Copies on they were greyed as if they were not there.
- The player's picture is sharp from the start for tracks kept on this device.

## [2026.12.22] - 2026-12-23

### Upgrading
- Update the server and restart it, then the Android app and the desktop app on every device: controlling one device from another needs all of them.

### Added
- A phone or a browser is the remote for a TV or another Standalone device: pick it in Play On once, and every track and every control goes there until you press Disconnect.
- Performance Mode, at the top of Settings › Display, for slow devices: no background, rain, blur or animations. `--performance` starts the desktop app with it.

### Changed
- Play Separately in Settings › Playback is now called Standalone.
- Picking a Standalone device that is playing no longer replaces its music when yours is paused.

### Fixed
- Moving with a remote or the arrow keys is quick in a large library. Each press took longer the more tracks there were, many seconds on a TV.
- A remote no longer stops working when the app misses that OK was let go.
- A list sent to another device keeps its shuffled order when that device lacks some of its tracks.

## [2026.12.21] - 2026-12-23

### Upgrading
- Update the server and restart it (sending music to a separate device needs it), and the Android app and the desktop app on every device.

### Added
- Ametone works with a TV remote: the arrows move a white outline, OK plays, holding OK opens a track's menu and ☰ opens the player, and again goes to the bar at the bottom. The guide has a part for TVs.
- On a computer, press Tab and the arrow keys move the selection the same way. Esc or a mouse click ends it.
- Music can be sent to a device with Play Separately on, such as a TV: pick it in the Play On list. It plays there on its own, and the sender is paused where it was.

### Changed
- Android app on a device with little memory: the background and rain start off for every account, and are lighter when turned on.

### Fixed
- The outline of a selected row goes round the whole row. It stopped before the heart and the menu button.
- Android app on a small TV stick: it no longer closes by itself after each start. If it was closed right after opening, the next start is without effects.
- Android app on a TV: the arrows no longer move the song by accident, and the search field no longer opens the keyboard when you only pass it.
- Android app on a Fire TV: Choose Music Folder no longer closes the app. A device without a folder picker shows the button greyed and says why.

## [2026.12.20] - 2026-12-22

### Upgrading
- Update the server and restart it (the fixes for edited tracks are there), and the Android app and the desktop app.

### Added
- While you search a list, the search field shows how many tracks match ("1 of 7"), in Browse too.
- Playlists: Reorder, in the menu behind the pencil, shows the drag handles until Done. The rows are plain otherwise.
- Android app: Storage & Offline shows the phone's real free space.

### Changed
- Each list keeps its own search and filters. A search in one list no longer hides tracks in the next.
- A list's header always shows the whole list's numbers, whatever is searched or filtered.
- Ambience: the mixes stand in one row that scrolls sideways, and are no longer greyed while Background Sound is off.
- Android app: Server and Proxies in Settings › Library are one block. Change Server and Disconnect are in its ⋮ menu.
- Public Address is in Settings › Library now. The Sharing section is gone.
- Storage & Offline: "Free" is called Budget Left. Browsers no longer show free disk space, because the number they give is not real.
- Import shows times as 0:00, like the lists and the player. Several texts are clearer.

### Fixed
- Saving new effects on a track no longer makes its cover disappear until the next reload.
- Saving new effects keeps every album in the file, shows the new length at once after a new cut, works for M4A and Opus files, and never leaves a second file behind.
- Stats: the change under a number is no longer cut off on a phone.
- Server Storage no longer lists Hot Copies twice when the cache is on the library's drive.
- A switch's knob looks centred.

## [2026.12.19] - 2026-12-22

### Upgrading
- Update the server and the desktop app (the fix for Library Away is in both), and the Android app.

### Changed
- Add To: a list that already holds the track shows a tick instead of "Already in it".
- The playing device tells your other devices what it plays every 15 seconds instead of every 5 (and at once on play, pause, seek and a new track), so less traffic and battery. One that stops answering shows so after 45 seconds.

### Fixed
- Desktop app: Library Away no longer comes and goes while the server is there. A request that met a connection the server was just closing is sent again, and the app calls the server away only when it really does not answer.

## [2026.12.18] - 2026-12-22

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server; changes kept by an app while an older server was away are sent to it one by one.

### Added
- While the server is away, every change of your own waits on the device and is sent when it answers: pins, new playlists (with what you add to them), renaming, ordering and deleting playlists, Looks and EQ profiles, Shared lists, Move to Trash, Restore, Move to Unresolved and Resolve. New pictures, imports and settings still need the server.
- Browse: a pinned card has a small pin before its name. The round pin on the picture shows only on hover.

### Changed
- Surfaces: with Tinted, buttons, the search field, the sidebar's tiles and the filter chips take the glass's colour too.
- Lists opened from a button (Sort, the filter's field) open downward into the room below and close when the page scrolls. The Filter panel scrolls with the page.
- Settings › Plugins has a shorter line under its title.

### Fixed
- Desktop app: a library server reached through Cloudflare no longer shows "Internal Server Error".
- An open list no longer moves while its button is held.
- Browse: a grid opened with the chevron no longer jumps into place when you come back to it.
- Sidebar: the group headings line up with the rows' pictures, and their + with the rows' menus.

## [2026.12.17] - 2026-12-20

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.
- If you had Cover under Surfaces, choose Cover in Colour too, so the glass keeps following the cover.

### Changed
- Surfaces: Tinted takes the place of Cover. Its glass has the colour chosen in Colour, right above; with Cover chosen there it follows the cover as before.
- Nix: the app menu always opens the installed version, also right after an update. The update that brings this needs one last log out.

## [2026.12.16] - 2026-12-20

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.

### Fixed
- Android app: a fast scroll no longer pulls the whole screen sideways or down, with the bars, the player and the background.
- Clear and Cover on computers run smoothly: the light is bent only along the edges, where it shows.
- The player's glass is blurred like the other panes, and no faint line flickers in it beside the playing track.
- Library Away: Retry has room for its word.
- Android app: the stretch at a page's end follows the finger evenly instead of in jumps.

## [2026.12.15] - 2026-12-20

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.

### Changed
- Frosted is the default for Surfaces. If you have chosen one yourself, it stays; Solid is in Settings › Display › Surfaces.
- Android app: at a page's end only the content stretches and springs back. The background, the top bar and the player stay still.

## [2026.12.14] - 2026-12-20

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.

### Changed
- The server or the music folder away, and changes not sent yet, show as a small pill under the top bar instead of a card that moved the page: Library Away shrinks to an icon after 5 seconds, a tap says what is wrong. An import's pill gives way to it and comes back with the current count.
- Android app: the Music Folder is always there, and one Server row in Settings › Library says whether a server is connected, with Connect, Change Server and Disconnect. It replaces This Phone's Library.
- Frosted, Clear and Cover reach the cards of Settings, Import, Ambience and Stats, switch rows, switches, fields, empty covers, the sidebar's icons and filter chips. Solid stays as it is.
- Clear and Cover on computers end in a soft edge instead of a bright line.
- Readability's Soft Shade is called Shade, so its name fits.
- The heart in the Library's toolbar says how many tracks are left in a toast, so the list no longer moves down. The count stands beside the filters while there are any.
- Text of several lines has even lines, not one word alone on the last.
- Download Finished Sound is called Completion Sound, and shorter texts in Settings › Library and Surfaces.

### Fixed
- An import's pill no longer stands still when the server did not answer once.
- On phones the sliders and wide buttons in Settings start under their label again.
- The trim times in Import stand together as one range and end at the card's edge.
- The pin on an artist's picture sits at its edge on phones too, not near the middle.
- The cover in the metadata editor is square.

## [2026.12.13] - 2026-12-19

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.

### Added
- Settings › Display › Surfaces: the bars, menus, player and buttons can be Frosted, Clear (bends what is behind, on computers) or Cover (in the colour of the cover that plays). The glass is always dark enough to read, and Glass Darkness makes it darker. Solid stays the default.
- The desktop app opens audio files from your file manager: they play at once, and Import adds them to the library.

### Changed
- The address list in Settings › Library is called Proxies, on the desktop and in the app: other ways to the same server, never another library.
- my-you-eye 2026.12.7. Adding a value twice to a tag field keeps the text and marks the one that is there; the down arrow opens a tag field's suggestions; a new extra header row takes the cursor.
- A tap on the track that is loaded starts it over instead of pausing it.
- Shuffle and Repeat go off when the player closes, when the list ends and after an hour without playing.
- A press on the open page's tab goes to its top.
- While a row is dragged to a new place, the others move aside. Long playlists keep up with the pointer.
- Text in fields, switch knobs on large screens, the Play icon, the "+" in Browse and the seek bar sit exactly where they should.
- A chooser's list is as wide as its field on a phone.
- Text on the background has a soft shadow and a lighter grey, so it reads over any picture. Readability's Auto is now Soft Shade, with a longer fade.
- The Proxies heading is one line: its explanation is behind the (i), Check Now is an icon.

### Fixed
- On a computer each page keeps its own scroll position; before, a page opened where the last one was scrolled to.
- On phones the scrollbar under the stat cards and other sideways rows no longer stays on screen.

## [2026.12.12] - 2026-12-19

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.
- Update your plugins in Settings › Plugins: the new details, the better matches and links to lists need their newest versions.

### Added
- Importing several tracks runs on the server: it goes on when the page is closed or the server restarts, and each track is in the library as soon as it is in. "Importing 4 of 10" shows under the top bar and opens the list, with what could not be imported, why, and Try Again.
- A link fills in every artist, the album and the track number when its source knows them.
- Each list keeps its own sort order, on the device.
- Add To marks the playlists that hold the track already, and can make a new playlist. With several tracks picked it offers Shared lists too.
- The artist line in the player opens the artist.
- Keys outside text fields: Space plays or pauses, the arrows seek, Shift with the arrows changes the track, Ctrl+S saves in Import.
- Plugins listed in `AMETONE_PLUGINS` can be updated in Settings, and a version changed there is installed at the next start.

### Changed
- The full player on computers looks like the phone's: it slides up over the blurred cover and back down, and a drag down closes it.
- A pasted link to an album or a playlist waits in the search instead of opening the editor for a moment.
- The editor shows what it waits for in the preview card while a link or a file loads.
- Importing several tracks leaves alone what the library has whole already, under any name.
- Tag fields suggest only while you type. A tap on an empty custom tag row adds one. Copy Metadata From lists no Unresolved tracks.
- Loudness is Off by default in the editor.
- New in Import keeps your search and its results.
- A track's menu is in groups, a right-click opens it at the pointer, and controls that do not apply show greyed instead of disappearing.
- Clearer outlines and slider tracks, readable story cards, and larger taps for small controls and switches on phones.
- The page of a share link that has ended has Ametone's look.

### Fixed
- Android app: a track kept offline plays at once after the app was opened again, also when the server is slow or silent. Before, it could wait for the server for minutes.
- The player shows the picture of a track kept offline while the server is away.
- A device that opens shows its own last track when nothing has played for an hour, not another device's.
- The Share dialog no longer opens with a ring on a duration that is not the picked one.

## [2026.12.11] - 2026-12-14

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.

### Added
- A link to a playlist or an album that is private or gone says so, and one that a plugin can list only in part says how many tracks there are.

### Changed
- Tracks in Unresolved no longer offer Favorite, Share, Add To and Keep Offline. Sharing a list leaves them out, and guests of a Shared list do not see them until they are resolved. Then they are back at their place.

### Fixed
- The app opened again after it was closed, or after the phone ended it, has its whole list: Next and Previous work, and Up Next, Shuffle and Repeat are as they were. Before, only the track came back, and the other devices lost the list too.
- When Up Next has played, the list goes on from where it was. Before, it went on from the queued track, or from its own second track.
- The silence Trim slider no longer moves a cut you set yourself, or the one a track was saved with. Trim off gives back the whole track where you set no cut.
- A slow answer no longer makes the apps say that the server cannot be reached. Play in Import waits while the server fetches the track, shows it on the button, and a second press stops it.
- Deleting a track that is open in the editor with changes no longer asks about it when you edit another one.
- A Music Folder track in Up Next stays there when the library is loaded again.

## [2026.12.10] - 2026-12-14

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.
- A desktop app on another server's library shows Play Separately and Move to Unresolved once both are updated.

### Added
- Play Separately, in Settings › Playback: a device with its own player, for several people on one account (a TV at home, a car). It neither stops your other devices nor is stopped by them. Playlists and Favorites stay shared, and its listening counts in your stats.
- Android app: open an audio file from a file manager or a chat with Ametone. It plays at once in the full player and is added to nothing. An Import button opens it in Import.
- Move to Unresolved, in a track's menu and in the Actions of a selection.

### Changed
- Unresolved has two actions: Resolve puts tracks into the library as they are, Review opens them in the editor. They replace Add as They Are, Review One by One, Fill In From File Names and Add All to Library. A tap on a track there plays it.
- A file without a title gets its file name as the title, whole. Look for New Files does the same for tracks that have none.
- Importing several files asks Add, Review or Review Later.
- On a phone, Import's player pauses when you leave the app or the screen turns off, and keeps its place.

### Fixed
- While the server is away every player button works, also when another device was playing. Play goes on from the position on screen, and one press is enough after a server restart.
- When two devices played while one could not reach the server, the one where Play was pressed last goes on.
- A connection to the server that died without a word is noticed and opened again.
- A track saved in the editor without a change leaves Unresolved in the apps too, and no longer comes back.
- Two changes saved at the same moment no longer fail, which could leave a track just saved out of the list until a restart.
- On a phone, Import's player and the library's no longer sound together.

## [2026.12.9] - 2026-12-14

### Upgrading
- Update the server, the Android app and the desktop app. Older apps keep working with the new server.
- Going back to 2026.12.8 or older after this version deletes, at that server's start, the records of tracks whose file is not found (their plays, Favorites and places in playlists). This version keeps them.
- A desktop app or server that uses another server's library now serves only its own window. Apps and web pages that used it as their server connect to the library server itself.
- Nix: install from `github:sadigaxund/Ametone/latest`, which always points at the newest release. See the desktop guide.

### Added
- Music files moved, renamed, changed or deleted outside Ametone keep their tracks: plays, Favorites and playlists stay, and details changed in another program come into the library. A track whose file is not found stays in the library, greyed, with where it was last seen. If the whole music folder is away (an unplugged drive), nothing is changed until it is back.
- Shared lists: Keep Up to Date follows its playlist, Favorites or Browse group. New Shared List is the + on the Shared heading. A share keeps its own copy of the picture.
- Your own share link opens your own Shared list in the app, without counting a visit.
- The shared page has an Open in App button in its header on Android.
- Android app: Change Server in Settings › Library. What belongs to the old server is said and cleared, and changes made for it are kept until they reach it.
- Desktop app: one dialog connects to a library server, step by step, and says why when it cannot.
- Subtitle is a sort choice.
- The phone's player island can be swiped away in both directions.

### Changed
- The Android app and the phone's own files are edited in Import's editor, like everywhere else, with Cancel and Save. Changes you leave are kept for that track, and opening another track asks first.
- Import's main button says Save.
- Display › Colour has four options with every background: Native, Cover, RGB and Custom. Colour from the background picture is gone.
- Info texts are written for a first visit, and texts that list options put each on its own line.
- Nobody sees what their role cannot use. Unresolved is in the sidebar only while something is in it.
- Shared and Shared with Me come before Pinned in the Library sidebar.
- Settings › Users looks the same on phones and computers.
- Stats › Shared: Guests' Listening is drawn in thin bars over 12 months, and less than a minute says so.
- The Share dialog's preview is wide again, with the chosen look's own settings.

### Fixed
- Edits reach M4A, Ogg, Opus, FLAC and WAV files, not only MP3. Ogg and Opus covers show in the app.
- Changes made while the server was away always arrive, once, and the newest edit wins.
- Back, Forward and reload work everywhere. Back from the editor no longer left the Library loading.
- The editor shows the Enhance strength a track was saved with.
- Desktop app: opened again right after it was closed, it sometimes showed no window.
- Desktop app: adding a server showed nothing until the app was restarted.
- The phone's track menu showed a broken picture for a track without a cover.
- Each role reaches only what it may use, on every page of the server.

## [2026.12.8] - 2026-12-12

### Changed
- On a server without a library, adding a user starts on the Editor role, because a Listener may not import.

### Fixed
- A server without a library (plugin-only) showed only Import: Settings was missing, so its admin could not add users or plugins, and nobody could change their password.

## [2026.12.7] - 2026-12-12

### Changed
- List headers are laid out the same on phones and computers: the numbers under the picture, then the buttons, with Play at the right end.
- Phones: the list picker in the Library closes smoothly when you pick a list.
- Import: the sources are in a fixed order: This Phone (Android app), Internet Archive, then plugins in the order they were added. This Phone is selected when Import opens, and the source you pick stays selected after New.
- The end of Settings shows both versions, "Client" for the app or page and "Server" for the server.

### Fixed
- Music could play with no player on screen after another device had closed its player, or after the connection to the server was lost for a moment.
- Two devices could play at the same time after one of them had lost its connection.
- A tap on a track could do nothing when a message from the server arrived late.
- The Nix package of the desktop app did not build.

## [2026.12.6] - 2026-12-12

### Upgrading
- Update the server and the Android app. On 2026.12.5 every server restart could stop Play from working in the app and make it download its automatic copies again.
- Settings › Account: use Sign Out All Other Devices once to clear old entries. From now on each device has one.

### Added
- Stats keep copies of their own: one a day for a week, then one a month for a year. If the stats file cannot be read, the server goes on from the newest copy and the Stats page says so.
- Settings › Account › Connect a Device: the code is in a field with a copy button.

### Changed
- Signed-In Devices has one entry per device. Signing in again replaces the older entry.
- Restart Now in Settings › Plugins no longer reloads the page, and the music plays on.
- Settings: a plugin's line shows its source and its state in plain words. On a phone, each user takes one line.
- Import: the source picker fills the card on a phone and scrolls sideways, so no name is cut.
- Phones: a track's menu closes by dragging it down from anywhere, and its main buttons are Next, Queue, Favorite and Add.
- Android app: Save to Phone is now Save to Music Folder.

### Fixed
- After a server restart, the Android app and the web client could answer Play with "Could not play this track" until another track was picked.
- Android app: a server restart deleted the automatic offline copies and downloaded them again.
- A server restart paused the music on every device.
- A library file the server could not read, such as the stats, was replaced by an empty one. It is now kept beside the new one.
- Listening from the last seconds before the server stopped was lost.
- When the first admin became an editor or was removed, the next admin saw that account's plays, Favorites and stats instead of their own.
- Copy buttons did nothing on a server opened by a plain http address.
- Changing your password left an entry named "A browser" in Signed-In Devices.

## [2026.12.5] - 2026-12-12

### Upgrading
- Android app: update if you have 2026.12.4, where playback paused itself about a second after every Play.
- Update the server too, not only the apps: fetching only changes and the readable refusals come from it. Older apps and servers keep working with newer ones.
- The Internet Archive plugin that comes with Ametone moves to 1.3.0.

### Added
- A link to an album, a playlist or a show lists its tracks in Import, to pick the ones you want, when the plugin supports it (Internet Archive and Live Music Archive do).
- Import: several search results can be picked and imported together, with the same three choices as files.
- Settings › Users shows each person's picture.

### Changed
- Actions answer at once and the server works behind them: Move to Trash, Restore, adding to and removing from playlists, reordering, Favorites, edits, and Unresolved's Add as They Are and Fill In From File Names. If the server refuses, the change goes back with a message.
- The library list is fetched as changes since the last time instead of whole, and Stats only when its numbers changed.
- The apps open at once on the library they remember, and check the server behind it. Stats opens on its last report.
- A pasted link and a library track's Edit open the editor at once, and the rest loads behind it.
- Selecting several tracks shows the count and one Actions menu, in every list.
- Android app: Rescan reads only new and changed files.
- Settings: what only an admin can change is read-only for everyone else.
- Phones: opening one (i) closes the other.

### Fixed
- Android app: playback paused itself about a second after every Play.
- Desktop app with its library on another server: saving a track failed since 3.11.0.
- Android app and web client: when the server refused something, the app showed a general error and could take the server for unreachable. It now says the reason.
- Android app and web client: after opening, the library could stay the remembered one until the app was opened again.
- A playlist's count included tracks that no longer exist.
- List headers without a cover pulsed once a second with the RGB accent.
- Menus with explanations cut them off, such as the roles in Settings › Users.
- While selecting, a tap on a row's tick did nothing.
- Desktop app: `backend-start.log` repeated the whole session's log.

## [2026.12.4] - 2026-12-11

### Upgrading
- Files without a title or artist tag now go straight into the library and show as "No Title" / "No Artist" (the tags stay empty). Tracks already waiting in Unresolved stay there; its new Add All to Library button moves them in one go.
- Logs: the server no longer writes a line for every request (set `LOG_LEVEL=DEBUG` to get them back). `AMETONE_LOG_FILE` writes a rotating log file (`AMETONE_LOG_MAX_MB`, default 10; `AMETONE_LOG_KEEP`, default 3); the desktop app uses it, so its `backend.log` no longer grows without end. The Docker Compose file limits container logs to 3 × 10 MB; copy its `logging:` block if you keep your own compose file.
- Error messages from the server are now short fixed sentences; the full error goes to the server's log. Scripts that matched an error's text should match its status code instead.
- "Processing only" servers are now called "Plugin Only"; the guide pages moved to `plugin-only-server.md` and `android-with-plugin-only-server.md`.

### Added
- Importing several files asks the same three things everywhere: Add as They Are, Review One by One, or Review Later (into Unresolved). In Review One by One, a skipped file, and the ones not reached when you cancel, go to Unresolved instead of being left out.
- Unresolved: Add All to Library, beside Shuffle and Look for New Files.
- Android app: playback pauses for a phone call and resumes after it, and gets quieter while a navigation voice speaks.
- The backdrop and the logo follow the music for tracks kept offline even while the server is away (offline copies keep their music analysis), and are measured live from what plays when no analysis exists.

### Changed
- Notifications are small pills under the header, as wide as their text. Each one leaves after 3 seconds and never stays stuck; tap it or swipe it up to dismiss it sooner. Their texts are one short sentence, without names, paths or raw error text.
- A picked file opens Import's editor at once; its upload fills the bar's first stage, Import shows the percentage, and New reads Cancel until the server has the file.
- Phones: holding a track (or its ⋮) opens a sheet from the bottom with Play Next, Add to Queue, Favorite and Add To as big buttons, then the rest.
- Up Next starts hidden; a dot on its button shows when the queue has tracks. Its rows have only Play Next and Remove, without selecting.
- Android app: This Phone is one of the Search card's sources, and other apps' own folders (`Android/media`, such as WhatsApp's voice notes) are never searched.
- Import's preview card has no Before / After switch any more; the × on each active effect and each group's switch still turn effects off.
- Stats: Lists rows read label, number, chevron; Where Plays Came From uses Device, Hot, Library, Compact with an (i); the Library tiles are Tracks, Total Length, On Disk and Formats, with Artists, Albums and Genres in one strip.
- Shorter menu labels (Remove, Don't Keep, Pin, Save to Phone, Upload Image); Up Next's menu always has Play Next, greyed on the first row.

### Fixed
- After the server was away, the backdrop and logo could stay still for a track until the app was reloaded.
- A notification could stay on screen on phones until the screen was touched elsewhere.

## [2026.12.3] - 2026-12-10

### Upgrading
- Behind a reverse proxy other than Cloudflare (Caddy, nginx): update. The limits on guessing passwords now see each visitor's own address (`X-Forwarded-For`, `X-Real-IP`, believed only from a proxy on the same machine or home network). Before, every visitor counted as the proxy, so one person guessing could hold everyone off for a while.
- Android app: this is the first APK signed with the release key. It cannot install over an earlier one: uninstall the old app once (Settings › Library › Backup first, if the phone keeps its own library).

### Added
- Built-in lists (Favorites, Kept Offline, Music Folder, Unresolved, Trash) explain themselves in a small (i) after "Library · Built-in".
- The Trash shows its count in the sidebar, and Size and Next Gone In beside Tracks.
- A guide page on HTTPS: when you need it, and how with Cloudflare, Tailscale or your own domain and Caddy.

### Changed
- On phones, Import's button shows the save itself (the percentage, then "Saved ✓"), keeping one size; no extra status line.
- The Tag Separator's explanation in Import's Advanced is an (i) beside its name.
- Settings › Users: every row keeps New Password and Remove; on your own row they are greyed out.
- "Where plays came from" lists its sources in two even columns.
- The server address hints say just "e.g. music.example.com".

### Fixed
- Browse › Years: the No Year card showed a placeholder name instead of a cover.
- Track rows on a page that keeps no offline copies (a plain http address) started their artist line with a blank space.
- Import's Files drop zone is a 2:1 box again.
- An empty library's Import Files opens Import, not Unresolved.
- Desktop app: the AppImage started no backend (it carried a link to its build machine's Python instead of a copy). The 2026.12.2 files on its release page were rebuilt.

## [2026.12.2] - 2026-12-10

### Upgrading
- Plugins: Ametone now remembers the library versions of the last plugin build that worked (`plugins/lock.txt` in the cache folder), so adding or removing a plugin no longer moves another plugin's libraries. Updating a plugin still picks fresh ones.

### Added
- Open other people's Shared list links in the apps: the Android app offers to open them ("Open with"), the desktop app opens them in its window, and Import's link field takes them too. The list opens in the Library as a guest, and Shared with Me keeps the ones you opened, on this device.
- The shared web page offers Open in the App on Android.

### Changed
- Every track row has one menu: right-click, a long press or ⋮ opens it, and its first item is Select, which starts picking several. A long press no longer starts a selection by itself.
- Trash, Up Next, Shared list and This Phone rows keep all their actions in that ⋮ (Restore, Delete for Good, Play Next, Remove…).
- The selection bars write Play Next, Add to Queue and Remove out in their ⋮ instead of showing icons.
- Up Next has no drag handles: Play Next and Clear take their place.
- In a Shared list, "Remove from This Shared List" is now "Remove from List".
- Android app: the Music Folder sits with Browse, Favorites and Unresolved; the Folders heading is gone.
- The covers' round hover checkbox is gone; Ctrl-click and Shift-click still pick tracks on a computer.
- Settings on a phone: Library Opens On and the plugin field fill their line; Automatic Copies sits under Download On.
- The empty Now Playing card on Browse has the same height as on the other lists.
- Sort buttons show their whole label; dialogs with a lot in them scroll inside; small look fixes from the updated component library.

### Fixed
- Desktop app: a library folder that a server with accounts used before no longer shows a sign-in nobody can pass.
- Ending a selection with Esc no longer leaves a focus ring on the row.
- Choosing Select from a row's menu in the full player's Up Next no longer closes Up Next.

### Security
- Desktop app: Electron features the app never uses are switched off in the packaged app.
- Android app: release builds are minified and signed with a key from the build machine; Gradle checks the hashes of what it downloads.

## [2026.12.1] - 2026-12-09

### Fixed
- Crossfade in the Android app and the web client on another address: with it on, tracks played silently.

### Changed
- Covers with bars above and below a video frame (added by some downloaders) show and save without the bars.
- Copy Link always copies; Share Link beside it opens the phone's share sheet.
- The setup code sits in a box of its own in the server's log, easy to find and copy.
- Import's source chooser scrolls sideways when the names do not fit, instead of cutting them short.
- Settings › Storage & Offline on a plain http address says that music still plays and only offline copies need HTTPS.
- Android app: when Android will not ask for access to your music, This Phone offers Open App Settings.
- Import's main button says Import.
- Settings › Account: you are the first row, with your picture (its pencil changes it), name, role and Sign Out. Signed-In Devices shows each name in full, and Sign Out All Other Devices sits after the list.
- Settings › Plugins: the state badge leads the second line; Update, What's New and Remove are in a ⋮ menu.
- Settings: short number fields and the Tag Separator stay beside their labels on phones; the Tag Separator box is small.

## [2026.12.0] - 2026-12-09

Versions are calendar versions from now on (year.month.release); this release follows 3.12.0.

### Upgrading
- The Internet Archive plugin that comes with Ametone moves to 1.2.1.
- Plugins no longer update by themselves at start, and the "Update Plugins on Start" switch is gone. Settings › Plugins shows a newer release on each plugin's row with an Update button. Plugins added by package name are pinned to the version installed now.
- The API pages (`/docs`, `/redoc`, `/openapi.json`) are off unless `AMETONE_API_DOCS=1`.
- Docker: the container refuses to run as root (`PUID` or `PGID` 0), and the app's own files stay read-only to it. The Compose file drops capabilities it does not need.
- New Shared list links have 16-character addresses; links made before keep working.
- Signing in from a browser no longer returns the session token in the answer (it lives in its cookie only).

### Added
- Crossfade (Settings › Playback): Off, 2, 5, 8 or 12 seconds. The next track fades in over the end of this one while the app is on screen; elsewhere a track simply follows the last.
- Select several in the Trash (Restore, Delete for Good), in Up Next (Play Next, Remove), in a Shared list (Remove from This Shared List) and in Import's This Phone search (Add as They Are, Review One by One). On a phone, after a long-press, drag over rows to pick a range.
- Android app: choosing a new Music Folder asks once whether to add every track as it is or review them first.
- Desktop app packages for Linux on every release: an AppImage, a Flatpak bundle and a plain tarball; `docker-compose.yml` is attached too.
- A guide for every setup (`docs/guide/`, also the wiki), including Writing a Plugin.
- Set a server up from its environment: the admin account from `AMETONE_ADMIN_USER` with `AMETONE_ADMIN_PASSWORD` (or a password file), extra headers per library address from `AMETONE_REMOTE_HEADERS_FILE`.
- The app tells you when it and the server do not fit together ("This Server Needs an Update" or "Update This App"), and hides what an older server lacks.
- Unresolved: pick several and choose Add as They Are, Review One by One (the editor walks through them: "Reviewing 2 of 5", Skip, Save) or Fill In From File Names.
- Select several tracks: long-press on a phone; on a computer the checkbox on a cover, Ctrl-click or Shift-click. The top bar then offers Play Next, Add to Queue, Add To, Favorite, Keep Offline and Move to Trash for all of them.
- Browse: Albums, Artists, Genres and Years each end with a "No …" card for the tracks missing that tag.
- Play-ahead: the next two tracks and the last two played are kept on the device while you listen, so skipping or a change of server address does not pause the music.
- Android app: a server without a library works as a processing server. The app keeps its own library (the Music Folder); Import uses the server's sources, preview and effects, and a saved track lands in the Music Folder. Settings › Library says which kind of server it is.
- Android app: a Trash for the phone's own tracks. Deleting a Music Folder track moves the file into a hidden `.trash` folder there for 30 days (other players stop seeing it); Restore puts it back. Beside a server, the Trash lists both.
- Android app: Import shows the connected server's sources (links and search) above This Phone and Files.
- Settings › Plugins: each plugin shows its version, a newer release with What's New, and Update; checked when the server starts and twice a day.

### Changed
- The save buttons say just "Save" (editing a track, the phone's editor, the old details editor).
- Editing a track's details no longer downloads its offline copies again; only a change to the audio itself does.
- Android app: This Phone search lists music only (no voice notes or call recordings), with a Music · All Audio switch, and shows each file's picture.
- Phones: a track's Add To opens a sheet from the bottom; the share durations sit in two rows.
- Ripples is a switch of its own under Rain again (with Steady rain), in Settings › Display and a share link's Display.
- Settings › Account: Signed In As shows your name with a role badge.
- Menu items are in Title Case, without a trailing "…".
- The Share dialog's display preview is a phone again, without the Phone / Computer switch.
- Android app: Import shows Search above Files, as on a computer.

### Fixed
- Hardening across the server, the desktop app and the Android app: a Content Security Policy on the page, stricter checks on files, links, plugins and sign-in, and the media key no longer appears in the server's access log.
- Android app: importing a file whose name does not match its kind (a recorder's AAC or AMR saved as ".mp3", or no extension) works; the copy gets the right extension, and kinds that cannot hold tags keep their details in the app.
- On a computer, the empty now-playing card is as tall as the list header beside it.
- A server still on its setup card or sign-in no longer gets library and offline requests from the page: it shows only the background until the server answers, and offline copies start only on a library you may use.

## [3.12.0] - 2026-12-08

### Upgrading
- A server without any account now opens on a setup card and answers nothing else until you either create the admin account or choose **Continue without accounts** (both need the setup code from the server's log). To keep running without accounts and skip the card, set `AMETONE_AUTH=off`. Servers that already have an admin are not affected; the desktop app and `--demo` never show it.

### Added
- First start: a fresh server shows one setup card (Username, Password, Setup Code) to create the admin account before anything else, or Continue without accounts.
- `AMETONE_AUTH=off`: run the server without accounts.
- Server Storage: an (i) on Hot Copies, Compact Copies and Preview Cache saying what each holds.

### Changed
- Import: Search is above Files again, so a search no longer moves the search field up the page.

### Fixed
- Closing the player (swiping the phone's island away, or the bar's ×) closes it on every device of the account; another device's playback, or the app's next start, no longer brings it back.

## [3.11.1] - 2026-12-08

### Fixed
- Docker: a fresh, empty music volume (created owned by root) is handed to the app user at start, so a new install gets its library instead of falling back to Import only. A folder with files in it is never touched.

## [3.11.0] - 2026-12-08

### Upgrading
- Nothing to migrate by hand: new sidecar keys are additive, old "member" accounts read as Editors, and the Internet Archive plugin moves to its pinned release on start.
- With sign-in off, the server now answers only on home names (an IP address, localhost, a name without dots, `.local`/`.lan`/`.home`-style names, the Public Address). Reached under another domain without sign-in, list it in `AMETONE_ALLOWED_HOSTS` or turn sign-in on.
- One server per library folder: a second server (or the desktop app) on the same folder now refuses to start and says which one holds it.
- Tracks saved before keep their old Comment and source tags until they are saved again.

### Added
- **RGB** colour (Settings › Display › Colour, and a share link's background): the highlight, logo and background go slowly round the colour wheel, once every 10 minutes, at an even brightness.
- Roles: Admin, Editor and Listener. Editors import, edit and delete tracks; Listeners play, with their own playlists, Favorites and share links. Existing members become Editors; new accounts start as Listeners.
- Trash: deleted tracks wait 30 days at the bottom of the Library sidebar. Restore puts a track back in its playlists and share links at the same places; admins empty it.
- Extra Headers per server address (desktop, Android app, the app's connect screen), with a Cloudflare Access preset, for servers behind a login proxy.
- Uploads: a Largest Upload setting (4 GB by default) and a free-space floor; big files go up in pieces, so they pass tunnels that limit one request to 100 MB.
- The first account needs a one-time setup code printed in the server's log.
- Settings › Account: signed-in devices as a plain list with Sign Out All Other Devices.
- Library sidebar entries open their menu on right-click and long-press; a Folders heading for the Music Folder.
- The Share dialog's preview switches between Phone and Computer.
- The Tap sound when Save to This Phone finishes.
- Sign-in: limits on password and pairing-code guessing; first admin only from the home network.
- The app names a login page in front of the server (Cloudflare Access) instead of saying "no server".

### Changed
- "On This Device" is now **Kept Offline** and "On This Phone" is now **Music Folder**: on a phone the two names read as the same thing.
- Covers come from the source plugins (a plugin's `cover()`); Ametone itself fetches nothing from the internet. The Internet Archive plugin is pinned to a release.
- Artists, genres and extra albums are written as native multi-value tags; the source address is in one tag and Comment holds only the processing summary.
- Storage is named by role: Library, Cache and This Device. Hot copies turn off by themselves when the cache shares the library's drive.
- Shared playback is per account.
- A "once" share link is used up by its first play, not by a chat app's link preview.
- Android: Back moves through the app's screens; on the start view it sends the app to the background and the music keeps playing.
- The older effects path measures loudness and applies a fixed gain and limiter, like the preview.
- One server per library folder: a second one on the same folder does not start.
- Pictures next to the library wait with the batched library writes.
- Documentation: behaviour spec by area, build plan, README (ways to run it).

### Fixed
- The desktop app on another server's library now shows the "Can't Reach the Server" banner while that server is away: tracks not kept offline are greyed and Favorites, plays, tags and playlist changes wait until it answers.
- Smart playlists and new empty playlists were deleted when the server started.
- Android: after the app was in the background, it could show "another device" with its own name playing.
- Stats: time to first sound now runs from Play; a play's source is the one its first request came from.
- Settings showed its side index for a moment on a phone's first start.
- Stats: the plays line wraps on a phone.
- Phone tracks without a length in their tags get it measured.
- The desktop app on another server's library answered slowly (about 30 s a request) while that server was away; it now answers at once.
- A menu's tooltip no longer opens after the menu closes.
- Import's action bar no longer covers the cards above the player bar.
- The demo keeps its tracks' versions across restarts, so kept copies are not downloaded again; a newer version of a kept track arrives without the drop sound.
- Security fixes in the server, the desktop app and the Android app (details in the release notes once all are out).

## [3.10.0 – 3.10.1] - 2026-12-07

### Added
- Android: Server Addresses (Settings › Library): several addresses for one server, tried in your order; the app switches when the one in use stops answering, and the playing track moves along. The web client has the same list.
- Library: sort by Last Changed (now the default); Batch Edit also replaces Title, Subtitle and Year, and can remove a value from a field on every track.
- One Tag Separator for the library (`;` by default); fields no longer split on commas. Changing it offers Rewrite All Files for older tracks.
- Android: Delete works for the phone's own tracks (and Delete from Phone beside a server); saving a file already in the Music Folder asks first.

### Changed
- Covers are kept once per picture on the server, with one address each.

### Fixed
- Android: the pause when switching to a new track is gone.
- Editing a track in Import keeps its cut.

## [3.9.0] - 2026-12-06

### Added
- The Import preview moves the logo and the backdrop while it plays; files can be dropped anywhere on the page.
- Internet Archive (openly licensed music) comes with Ametone, removable in Settings › Plugins.
- Android: the backdrop reacts to long tracks (decoded a minute at a time).
- Shared lists: Display follows the app's Colour names and look settings, guests get the live logo.

### Fixed
- A GitHub repository link installs from its default branch.
- Add Plugin says why it is off; Sign-In and Add Plugin read in sentences.

## [3.8.0] - 2026-12-06

### Changed
- Import has two cards, Files and Search, the same on computer and phone; the editor's Cancel / Save bar ends the page.
- Metadata fields re-arranged (Artist, Album beside Year, Genre); smaller cover on phones.
- Lists without a picture get an accent-coloured header tint.

### Fixed
- Android: Font Size enlarges the whole page; writing tags into the playing track no longer stops it; the Cover colour works in the phone's own library; the backdrop keeps moving on WebViews that stop giving frames.
- Fog, Waves and Beams fit upright phone screens; the extra right margin on pages is gone.

## [3.7.0 – 3.7.1] - 2026-12-06

### Added
- Accounts and sign-in (off until the first admin is created), each with their own playlists, Favorites, stats, pins and Looks; phones sign in with an 8-character code.
- Share links for a playlist, Favorites, a Browse group or one track, with their own image, background and end date; Stats › Shared.
- Android app that works on its own with a Music Folder or beside a server, with Import, lock-screen controls, offline copies and a floating player.
- Backdrops that move with the music (Fog, Fireflies, Aurora, Beams, Waves, Bars), your own background image and one Colour setting.
- Library: subtitles, pins, Add tracks, Unresolved as a list, import review, editing a library track in Import; batched library writes.
- Downloading moved into source plugins (Settings › Plugins).

### Fixed
- 3.7.1 fixes the Docker build (3.7.0 has no image).

## [3.6.0] - 2026-12-03

### Added
- Full-window player on desktop with Up Next sliding in.
- Download Finished Sound, Library Opens On, and Ambience Listened in Stats.
- Sharing a link to the installed web app (Android Chrome) opens Download.

### Changed
- Header tabs glide; lists and Browse load small covers made once on the server.
- Background Sound files are kept by the app after the first play.
- Only `sakhund/ametone` is published from now on.

### Fixed
- Browse titles centred under covers; no permanent scrollbar on touch screens.

## [3.5.0] - 2026-12-02

### Added
- Fog background (Still, Glow, Mist) that breathes with the music.
- Background Sound: ten CC0 mixes, with their own volume and idle timeout.

### Changed
- Pause and play fade softly; the header always shows every tab whole.

### Fixed
- Chrome on Linux no longer opens a new audio stream on every Play and Next.
- A track's first play no longer stalls the server; Play during a fading pause keeps playing.

## [3.4.0] - 2026-12-02

### Changed
- Youtify is now Ametone: new name, raindrop logo, Rain Blue colours. Existing data moves over by itself on first start; the image is `sakhund/ametone`.

### Added
- Rain in the background (Off, Drizzle, Steady).

### Fixed
- The app no longer goes blank when the library server drops; automatic offline copies are off until turned on.

## [3.3.0] - 2026-12-01

### Added
- Listening fields (Plays, Time Listened, Last Played, Skips) to sort, filter and build dynamic playlists, with comparisons.
- Dynamic playlist starting points, Sort by and Limit.
- Version shown in Settings.

### Changed
- Stats Top card shows number one large with its cover; the phone player's cover reaches the title.

### Fixed
- Shared playback: play/pause is right after taking over.

## [3.2.0 – 3.2.2] - 2026-12-01

### Added
- Offline listening: keep tracks, playlists, albums or artists on a device, plus automatic copies within a budget.
- Stats tab, shared playback across devices, reworked Settings, and a demo mode (`--demo`).

### Changed
- Source installs: the backend lives in `backend/`.
- Layout follows the interface size and browser zoom; Unresolved and Browse line up with other lists.

### Fixed
- 3.2.0's Docker image did not start; 3.2.1 fixes it.
- Remove All empties the device for good.

## [3.1.0] - 2026-11-29

### Added
- First release of the rebuilt interface: live effect preview, Library, player, Settings and a Linux desktop app (see 3.0.0 below).

#  [v3.0.0] - 2026-11-29

A rebuild of the whole interface in React on the my-you-eye component library, with a new preview engine: effects now change live while the song plays, at any track length, and the saved file sounds exactly like the preview.

## ✨ Highlights

* **New UI:** Download, Library and Settings rebuilt in React 19 + Tailwind v4 on [my-you-eye](https://github.com/sadigaxund/my-you-eye). Same features, consistent components, keyboard and screen-reader support throughout.
* **Seamless Live Preview:** One Web Audio clock plays 2 s lossless segments. Changing an effect starts the new mix at the identical sample and crossfades to it: no gap, no jump, no restart. Seeking is the only jump.
* **No Length Limit:** The server renders 10 s chunks around the playhead (with pre-roll, so filters sound the same however a track is cut), with prefetch and an LRU cache capped by `PREVIEW_CACHE_GB` (default 2). The old 60-minute preview limit is gone.
* **Preview = Export:** Saves run the same filter graph, loudness gain and latency compensation as the preview (`fx` parameter of `/save`).
* **Many New Effects**, in five tabs with a per-group on/off switch:
  * Tone: EQ preset amount, bass / mid / treble, sub-bass, air.
  * Enhance: denoise and de-ess next to the enhancement modes.
  * Space: room / plate / hall reverb, echo, distance, stereo width, 8D rotation, headphone 3D, crossfeed.
  * Speed: speed with pitch, tempo with key kept, key with tempo kept.
  * Output: fades, balance, mono, loudness, silence trim.
* **Presets:** Slowed + Reverb, Nightcore, 8D Audio, Concert, Another Room, Underwater.
* **One-Click Off:** Active effects show as pills with an ×, plus *Turn all off* and *Original*.
* **Stable Loudness:** A measured gain plus a true-peak limiter replaces single-pass `loudnorm`, so the level never drifts within a track.
* **Coloured Seek Bar:** Each effect change colours the part you heard with it.
* **Player Controls:** Previous / play / next, then favourite, *Up next* and sleep timer; the sleep timer shows as a ring that empties as time runs out.
* **Big Screens:** The UI scales up proportionally on large monitors (like browser zoom); laptops and phones are unchanged.
* **Smaller Touches:** Looping marquee for long titles, toasts top-right, a larger file drop area.

## 🛠️ Bug Fixes

* **Search Crash:** Videos whose duration YouTube does not report failed with `'>' not supported between 'NoneType' and 'int'`.
* **Cache Robustness:** A yt-dlp `.part` file is never treated as a cached source; cache dirs and the DB heal themselves.
* **Reprocess:** Reprocessing from the library keeps a track's albums in the index.
* **Sidebar:** Playlist icons align with All tracks / Favorites / Browse by.

## ⚠️ Removed

* A/B snapshot chips, the Mixes list, Fast preview and Turbo render: the live engine makes them unnecessary.
* The `/stream*` endpoints and the `--turbo` / `TURBO_PREVIEW` option (replaced by `/preview/info`, `/preview/focus` and `/preview/segment`).

## 🐳 Deployment

```bash
docker pull sakhund/youtify:3.0.0
```

---

**Full Changelog**: https://github.com/sadigaxund/Youtify/compare/v2.4.1...v3.0.0

#  [v2.4.1] - 2026-07-03

Polish release: mobile layout fixes, richer facet heroes, playback that survives reloads, and a proper brand icon set.

## ✨ Highlights

* **Resume Across Reloads:** The player position is saved every few seconds and restored (paused) after a reload — one tap continues where you left off. Closing the collapsed player dismisses playback and the saved state; finished tracks don't resurrect.
* **Now-Playing Ambient Blur:** The now-playing sidebar (desktop) / expanded sheet (mobile) now shows the current track's cover art as a blurred, darkened backdrop behind the controls — matching the hero pattern used in Browse views.
* **Ambient Facet Heroes:** In Browse views the group cover doubles as a blurred, darkened backdrop filling the whole banner instead of leaving the right side empty.
* **New Brand Icons:** Gradient-note logo generated in maskable (Android-safe) and rounded variants — used as the favicon, apple-touch-icon, PWA install icons, and a small logo in the header. Replaces the generic emoji favicon and the white-circle-mangled install icon.
* **Full Value Space in Batch Edit:** `GET /suggestions` accepts a `limit` (up to 500); the batch-edit match field now lists every existing value instead of a top-10.

## 🛠️ Bug Fixes

* **Buried Browse Tabs:** With many pinned groups the tab strip scrolled invisibly (unreachable with a mouse) and hid the "+" pin tab under the See-all/Back button — tabs now wrap to extra rows.
* **Toolbar Rearrangement:** The library toolbar was restructured from a single flex-wrap row into two dedicated rows — **Filter** (label + field select + contains input + `+` icon + ✎ pencil icon) and **Sort** (label + sort select + direction + favorites). This eliminates the `+Add` button colliding with the Sort dropdown at desktop widths and prevents right-button overflow on mobile. `+Add` and `Batch Edit` shrunk to icon buttons (`plus` / `pencil` icons) to save space, and Filter/Sort labels gained `min-width` alignment so their dropdowns start at the same column.
* **Version String:** The API reported 2.2.4 since two releases; now tracks the real version.

## 🐳 Deployment

```bash
docker pull sakhund/youtify:2.4.1
```

---

**Full Changelog**: https://github.com/sadigaxund/Youtify/compare/v2.4.0...v2.4.1

#  [v2.4.0] - 2026-07-03

The library-overhaul release: track identity got rebuilt from the ground up, files added outside the app can be adopted, metadata can be edited in bulk, and a two-tier playback cache (server SSD + offline device cache / PWA) keeps the HDD idle.

## ✨ Highlights

* **Name-Aware Track Identity:** Tracks are now keyed by *source video + cut range + name-deriving metadata* instead of the raw YouTube id. Different cut segments of one long video — and different titles over the same audio — coexist as separate tracks sharing a single archived original, while a same-name re-save updates in place (play stats and favorite preserved, audio file replaced — no more orphaned `_copyN` files). Legacy ids stay valid via a read-time fallback; no migration needed. A new `POST /save/peek` dry-run powers a pre-save warning when a download would overwrite an existing track.
* **Discovery & Unresolved Drop-Zone:** *Settings → Scan for new files* adopts audio files placed in the save dir outside the app (top level by default, recursive opt-in) as **unresolved** tracks, prefilled from embedded tags. They wait in a dedicated sidebar drop-zone — kept out of All Tracks, facets, and playlists — where clicking a row opens the metadata editor; saving resolves it. The same zone accepts drag-and-drop batch imports (`POST /library/import`).
* **Batch Metadata Editing:** Find-match-alter across the whole library (`POST /library/batch-edit`): rename or delete a custom key everywhere, or replace one value with another — token-aware for multi-value fields (`Sad` inside `Sad|Angry`). Toolbar button opens a modal with a live affected-count preview and confirm.
* **Pinned Browse Groups:** Any custom metadata key (e.g. `Mood`) can be pinned as an extra Browse-by facet next to Albums/Artists/Genres/Years via the new **+** tab; pins persist per device and support custom facet covers.
* **SSD Hot Tier + Offline Device Cache (PWA):** One policy (favorites → most played → most recent, greedy-filled into `HOT_CACHE_GB`) drives two caches: hot tracks are mirrored to the SSD cache dir and served from there (`GET /cache/status`, `POST /cache/refresh`), and a service worker caches played tracks on the device, prefetches `GET /cache-plan`, and answers Range requests from the stored blob. With HTTPS, Youtify installs to the Android homescreen as a PWA.
* **Settings View:** New nav tab housing Storage & cache (hot-tier usage/refresh, device cache usage/clear) and Library maintenance (scan, rebuild) — replacing the old header buttons. The library header row is gone; batch edit lives in the toolbar as a layout-stable overlay.

## 🛠️ Bug Fixes

* **Segment Overwrite Data Loss:** Saving a cut of a long video used to overwrite the previous segment's sidecar and DB row, permanently losing its metadata and orphaning its file. Fixed by the identity rework (DB schema v5; the disposable index drops and rebuilds from sidecars on version mismatch).
* **Stale Frontend Assets:** `/static` was served without cache headers, so browsers heuristically cached the JS for days and shipped fixes never reached open clients. `/` and `/static` now send `Cache-Control: no-cache` (cheap 304 revalidation).
* **Cross-Player MediaSession Clobbering:** The preview player's pause/position listeners overwrote the library player's lock-screen state (the "mobile controls don't work" symptom). An ownership tag now keeps the inactive player's hands off the OS media session.
* **Autocomplete Popups on Unfocused Inputs:** Both shared suggestion helpers now guard on focus, covering artist/genre/album chips, year, and custom-key fields in the download form and edit menu; filter fields gained autocomplete too.
* **Chip Inputs Losing Fast Pastes:** Saving immediately after pasting into a chip input could read the chips before the pending text committed; reads now include pending text without minting spurious chips.
* **Metadata Renames Mislabeling Extensions:** Editing metadata on a FLAC/WAV track renamed the file to `.mp3`; renames now keep the real extension.
* **"← Library" Navigation & Placeholder Icon:** The back button no longer dumps you on the Downloads tab, and the no-cover note icon is properly centered.
* **Concurrent Stat Updates:** Play-count/favorite sidecar writes are serialized so simultaneous clients can't drop each other's updates.

## 🐳 Deployment

New optional env var: `HOT_CACHE_GB` (default `2`) — SSD hot-tier budget inside the cache dir. Serve over HTTPS (e.g. `tailscale serve`) to enable the device cache, full lock-screen controls, and PWA install.

```bash
docker pull sakhund/youtify:2.4.0
```

---

**Full Changelog**: https://github.com/sadigaxund/Youtify/compare/v2.3.2...v2.4.0

#  [v2.3.2] - 2026-06-30

Database index integrity fixes and automatic stale sidecar cleanup.

This patch resolves a persistent state-inconsistency bug where deleted MP3 files left dangling sidecars, empty playlists, and orphaned database rows that survived rebuilds and confused the library view.

## ✨ Highlights

* **Automatic Stale Sidecar Eviction:** The rebuild pipeline (`POST /library/rebuild` and server startup) now runs a pre-flight cleanup pass that removes sidecar JSON files whose referenced MP3 no longer exists, prunes dead `track_ids` from playlist sidecars (deleting empty playlists + their covers), and sweeps orphaned originals. The database is fully wiped before re-indexing, so only tracks with live files on disk appear in the library.
* **Consistent Playlist/Track Reconciliation:** Previously, deleted tracks left phantom playlists with stale track counts that survived every rebuild. The cleanup now deletes empty playlists and prunes missing `track_ids` from surviving ones, ensuring playlist metadata always reflects reality.

## 🛠️ Bug Fixes

* **Phantom Playlists After File Deletion:** Fixed a critical rebuild gap where `rebuild_from_sidecars` skipped missing files (correctly) but left their database rows untouched, while `rebuild_playlists_from_sidecars` never validated that its referenced tracks existed. Stale playlists now vanish with their tracks.
* **Orphaned Originals Accumulation:** Archived original audio files whose metadata sidecar was removed no longer accumulate unbounded under `.youtify/originals/` — they are cleaned up during the next rebuild.

## 🐳 Deployment

Pull the v2.3.2 image layer directly from Docker Hub:

```bash
docker pull sakhund/youtify:2.3.2
```

---

**Full Changelog**: https://github.com/sadigaxund/Youtify/compare/v2.3.1...v2.3.2

#  [v2.3.1] - 2026-06-10

## Changed (Mobile Polish)
- **Informational mobile mini-bar** — Redesigned as an edge-to-edge layout displaying title, artist, and playback position as a subtle background sweep. Interactive controls (transport, heart, sleep, seek, queue) are offloaded to the full-screen sheet opened by tapping the bar.
- **Browse "See all" workflow** — Dashed see-all cards are replaced by a compact "See all N ▸" button in the Browse-by header that opens a dedicated full-grid view of that facet, hiding the main toolbar and track list. Picking a card displays that group's tracks, and the hero's `← Back` button returns to the grid.
- **Horizontal facet navigation** — "Browse by" header layout is locked to a single line on narrow viewports, enabling horizontal scrolling across facet tabs and preventing text wrapping.
- **Toolbar optimization** — The favorites `♥` toggle is integrated inside the sort group to save vertical layout space on mobile devices.
- **Browse-by grid caps** — Grid view is capped at 4 cards per facet with an accompanying "See all N" / "Show less" toggle card.

## Fixed
- **Persistent asset creation dates** — `created_at` parameters are threaded from the sidecar back into the database during a rebuild, preventing file ingest times from resetting to the current time on startup.
- **Safe re-save data merging** — Re-saving an existing video identifier executes a sidecar merge on `/save`, preserving historical play stats, favorite flags, and creation dates.
- **Dropdown focus handling** — Suggestion dropdowns no longer stick open after losing field focus; a capture-phase outside-click handler and an Escape key listener dismiss them reliably.
- **Media Session hardening** — Hardened OS media control routines for Firefox and Zen browsers by re-applying metadata and handlers immediately after user-initiated play commands, enforcing explicit MIME types on artwork URLs, and skipping oversized data-URL graphics strings. *(Note: Hardened browser profiles must enable `media.hardwaremediakeys.enabled` for hardware keys and MPRIS integration to function).*

# [v2.3.0] - 2026-06-10

## Added
- **Play queue** — "Play next" and "Add to queue" entries in each track's kebab menu; an "Up next" panel in the now-playing aside (click a row to jump, `×` to remove, *Clear* to empty). Next/auto-advance actions consume the queue before falling back to the current filtered list. Session-only.
- **Sleep timer** — Moon button in the now-playing controls supporting off, 15, 30, 60 minutes, or end of track intervals. End-of-track halts playback without auto-advancing and preserves the queue.
- **Play stats** — Tracks `play_count` and `last_played` per track, incremented once playback passes 30s (or half of a short track). Introduces new sorting options (Plays, Last played) and adds Added/plays/last-played data to the row tooltip. Stats persist in the asset sidecar to survive database rebuilds and re-saves.
- **Favorites** — Heart toggle on each row, inside the now-playing panel, and in the kebab menu; a toolbar `♥` toggle limits the view to favorites, and favorite is exposed as a filter field for dynamic playlists. Persisted via the sidecar.
- **Fast preview** — Opt-in toggle next to Turbo that renders previews as 128k MP3 instead of lossless FLAC for quicker, smaller cache files. Cached separately per quality; final export quality is unaffected.
- **Multi-value Album** — Album field converted to a chip input. The first value acts as the canonical `ALBUM`/`TALB` tag (Jellyfin-compatible) and database column, while the full array is written as `ALBUMS` (TXXX frame / multi-value Vorbis), indexed for browse/filter/suggestions, and stored in the sidecar (`metadata.albums`).
- **Editable Browse-by thumbnails** — Pencil icon on the facet hero cover allows custom image uploads per Album/Artist/Genre/Year value (stored under `.youtify/facets/`), supporting removal with a fallback to the first track's cover art.
- **Artist default image from channel profile picture** — Background routine fetches the channel avatar as that artist's facet image on save if the first artist matches the YouTube channel name.
- **Copy metadata from another track** — "Copy from…" option in the download form and library editor opens a searchable picker to fill artists, genres, albums, year, and custom tags, leaving the title and cover untouched.
- **Custom-tag preset keys** — Key field suggests preset keys (Emotion, Mood, Language, BPM, etc.) merged with keys already present in the library; a default empty Emotion row replaces the old Composer row on new downloads.

## Changed
- **Gapless mix switching** — Download-preview player rewritten around two ping-ponging `<audio>` elements. The active node keeps playing while the idle node loads and seeks the newly selected mix; the roles swap once the new element is explicitly emitting audio (its clock advances). This replaces single-element swapping and volume-crossfade attempts, resolving load gaps, doubled/echoed audio, desync, restart-from-0, and dropped silence-trim starts.
- **Sync positioning** — Resume position computed as `max(range start, current playhead)` clamped to the file, ensuring first play honors the selected/silence-trim start and switches resume in place.
- **Stream file isolation** — `/stream` endpoint renders to a unique temp file per request using worker PID and UUID combinations, preventing parallel requests from the two audio elements from racing on destructive `os.replace` operations (`FileNotFoundError`).
- **Streamlined code structure** — Refactored `playPreview` routines into flat named phases and small helpers (`startEl`, `whenReady`, `seekThen`), and stripped out legacy crossfade logic.
- **Generate (batch mixes) removed** — The `⊞ Generate` modal and its render queue are gone; A/B mix chips themselves remain unchanged.
- **Composer field removed from UI** — Replaced by standard custom tag mappings, though uploaded files with embedded composer data still pre-fill a row. The backend continues to map a Composer custom tag to `TPE3`/`COMPOSER`.
- **Library metadata editor parity** — Artists, genres, and albums now use chip inputs with autocomplete mirroring the download form, respecting global tag separator settings rather than hard-coded delimiters.
- **In-place form reset** — The "New" action clears the form and returns to the search view immediately without a full page reload.
- **Metadata chip interactions** — Long metadata chips truncate with the full value accessible in a tooltip. The chip removal button appears on hover and requires a second confirmation click (turning red for 2.5s) to prevent accidental deletions. The custom-tag key column is narrower, and the `value…` placeholder hides once a chip exists.

## [2.2.4] - 2026-06-09

### Added
- **Browse by Album / Artist / Genre / Year** in the library — a cover-art card
  grid on "All Tracks" (responsive; circular cards for artists, square for the
  rest, with track counts). Clicking a card opens a hero view (cover + name +
  count + ▶ Play all) over that facet's tracks, reusing the existing filter/sort.
- **Output & technical panel** in the download view — a collapsible section above
  Download/New holding the export **format** (with a `source → target` preview),
  **Turbo Render** (moved here from the effects grid), the **tag separator**, and
  the **filename**.
- **Editable filename** — a ✎ custom toggle overrides the auto-generated name; the
  extension still follows the export format (`/save?custom_filename=`).
- **Multi-value Composer + custom tags** — Composer and every custom tag are now
  chip inputs (type + Enter → chip) with per-value autocomplete; suggestions are
  individual tokens (e.g. `Emotion: [Sad] [Angry]`, not the joined string).
  Stored delimiter-joined, so the DB/embedding are unchanged; `suggest_values`
  splits stored values into distinct tokens.

### Changed
- **Generate mixes now renders in background** with a queue + `N/total`
  progress; each chip appears only when its render finishes (cached, instant
  click). Clear stops the queue; further Generates append to it.
- **Turbo Render** moved from the effects grid to a header toggle beside
  Original (not treated as an effect). Effects grid is now a clean 2×2:
  Loudness, EQ, Enhance, Trim Silence.
- **Loudness labels** replaced LUFS numbers with friendly names: Loud /
  Normal / Quiet — everywhere (effects panel, Generate modal, Mix chips,
  library FX editor).
- **Album, Year, Composer, and custom-tag suggestions** migrated from native
  `<datalist>` to styled floating dropdowns (matching Artist/Genre) — opens on
  focus/tap, arrow-key nav, works on mobile.
- **Export format** shown as a single row with inline editable filename (✎ to
  edit, ↺ to revert to auto-generated name).
- **Tag separator** moved below the cover Upload/Reset buttons; Album field
  restored to full width.
- **Generate dialog** pills are now `white-space:nowrap` with proper hover and
  checked states. Removed Off/None options — leaving a row untouched keeps
  that effect off.

### Fixed
- Custom-tag value suggestions open on mobile tap (native `<datalist>` didn't).
- Tag separator input no longer triggers browser autofill.
- Generate dialog: opaque (was see-through), tidy layout, enhance "Off" was
  mislabeled "None".
- Export options panel: shorter title, label beside control, filename
  width-capped.
- "File Saved" toast no longer looks boxy on mobile.
- **Mix switch double-fire** — `applyParamsToControls` would trigger
  `onEffectChange` through control change events, causing a second
  `playPreview` call. Added `_applyingSnapshot` guard and stale-debounce
  cleanup (`clearTimeout` in `loadSnapshot`).
- **Gapless mix switching** — the preview uses two ping-ponging `<audio>`
  elements: the active one keeps playing while the idle one buffers AND seeks
  the newly selected mix; the swap is a hard cut performed only once the new
  element actually emits audio (its `playing` event). This finally removes the
  load gap, the doubled/echoed audio, and the desync that the single-element
  swap and the volume-crossfade attempts both produced.
- **Mix switch no longer restarts from 0 / ignores the start point** — the new
  element is seeked to `max(range start, current position)` and playback only
  begins after the seek lands, so first play honors the silence-trim/selected
  start and switches resume in place.
- **`/stream` concurrent renders** — each request renders to a unique temp file
  (`…rendering.<pid>.<uuid>.flac`); the first to finish publishes the result,
  the rest reuse it. Fixes the `FileNotFoundError` on `os.replace` when several
  `/stream` calls for the same mix raced (common now that two audio elements
  request in parallel).

## [2.2.3] - 2026-06-09

### Changed
- **Migrated to `pyproject.toml`** (PEP 621) for dependency management — replaces
  `requirements.txt`. Docker installs via `pip install .` directly.
- **Modularized frontend** — split monolithic 5089-line `index.html` into
  `style.css` + 8 focused JS files. Added FastAPI `StaticFiles` mount.
  Added `AGENTS.md` with code map.

## [2.2.2] - 2026-06-09

### Added
- **Manual file upload** — drop (or browse to) a local audio file in the download
  view to use it as a source instead of YouTube. Embedded tags (title/artist/
  album/year/genre/composer) and cover art are auto-read to pre-fill the editor;
  the file is probed for losslessness. New `POST /upload`; `/stream`, `/silence-info`
  and `/save` now accept a `source_id` alongside `url` (resolved by `resolve_source`).
- **Selectable export format** — Auto / MP3 320 / FLAC / WAV, chosen from the
  action bar. **Auto** keeps lossless sources lossless (lossless source → FLAC,
  lossy → MP3 320). FLAC is tagged via Vorbis comments + a Picture block; MP3/WAV
  via ID3. Export is a single pass from the source, so a lossless upload exported
  as FLAC/WAV has no lossy stage at all.
- **Batch "⊞ Generate" mixes** — pick sets of EQ / compression / enhance / intensity
  / loudness values and add every combination to the Mixes (A/B) list at once. Chips
  are added lazily (they render only when clicked), so big batches don't thrash the
  CPU. The Mixes list now holds up to 200 and scrolls.
- **⚡ Turbo Render (opt-in preview speed-up)** — caches lossless WAV checkpoints
  of the preview pipeline (decoded source + one per cumulative effect prefix:
  +EQ, +compression, +enhance) under `<cache>/work/ckpt/`. A new combo that shares
  a prefix with an earlier render resumes mid-pipeline instead of recomputing every
  stage (e.g. nudging the enhance knob reuses base+EQ+comp). Off by default; toggle
  in the effects panel, or set the default with `--turbo` / `TURBO_PREVIEW=1`
  (surfaced via `GET /config`). All intermediates are lossless, so no quality loss.
- **OS media integration on the download preview** — the preview player now also
  publishes title/artist/album + cover to the OS (lock screen / desktop widget)
  with play/pause/seek, matching the library player.

### Changed
- **Preview is now lossless FLAC** (was 320 kbps MP3) — faster to render *and*
  higher quality (no lossy stage). Download/export is unchanged (single-pass
  320 kbps MP3).
- **Max-quality source download** — yt-dlp now grabs the highest-bitrate
  audio-only stream (typically ~160 kbps Opus) instead of being pinned to the
  lower-bitrate AAC/m4a, and never falls back to a muxed video stream.
- **New search clears other videos' cache** — preview renders and checkpoints for
  other videos are dropped on each `/search`, keeping the current track's cached.
- **More search results** — text search now returns up to ~30 results in a
  scrollable list (was 10), no pagination.
- **Per-track ⋮ menu** — dropped *Play* (clicking the row already plays) and added
  a **Download** action (saves the library file with its proper name).

### Fixed
- **Library "Add to playlist…" menu** opened and closed instantly — the outside-
  click closer fired on the same click; menu-item clicks no longer bubble to it.
- **FLAC/WAV library tracks** now play and download with the correct content type
  (the endpoint always sent `audio/mpeg`).
- **Effect changes mid-render are no longer dropped** — re-render now triggers on
  playback intent (not just `!paused`) and is debounced, so changing a knob while
  a render is in flight applies without needing to pause + play.
- **Preview starts at the silence-trimmed range** — the start seek is re-asserted
  once the element becomes seekable (first load wasn't seekable yet, so it started
  at 0), and the resume position is clamped to the range start.
- `cleanup_cache` no longer aborts its sweep when it hits the `ckpt/` directory
  (it tried to `os.remove` a folder); it now skips non-files.

## [2.2.1] - 2026-06-08

### Added
- **Autocomplete on all metadata** — Album, Year, Composer, and custom-tag **keys
  and values** now suggest from the library (generalized `GET /suggestions?field=`),
  via native datalists on the download form and the library editor.
- **Edit playlists** — change a playlist's name, cover, kind, and (dynamic) filters
  from the sidebar pencil button (`PATCH /playlists/{id}`).
- **Reorder playlists** — drag sidebar entries to reorder; order persists
  (`POST /playlists/reorder` + a `position` field in the DB/sidecars).
- **Library is the default view** in server-save mode.
- **Mobile library (Spotify-style)** — the sidebar collapses to a `source ▾`
  picker, the track list goes full-width, and now-playing becomes a fixed bottom
  mini-bar (tap to expand to a full sheet, with a close button).
- **OS media integration (Media Session API)** — the current library track's
  title/artist/album + cover artwork are published to the OS, so it appears in
  Linux desktop media widgets (MPRIS) and mobile lock-screen/notification
  controls, with working play/pause/next/previous/seek. (Full controls on Android
  need an HTTPS origin.)
- **Per-track action menu** — the row's play/add/edit/delete buttons collapse into
  a single `⋮` kebab so titles get the space.

### Changed
- **Mixes** chips show effects as wrapping pill-tags instead of one bunched line.
- **Library Effects editor** laid out as a 2-column grid (was a single long column).
- **Download view compacted** — cover sits beside the metadata fields; the view is
  wider; Download/New + progress sit in their own action bar.
- Filter/sort controls grouped into a single header band above the track list.
- Now-playing panel is compact (cover capped) and no longer dominates the column.
- Log lines + the startup banner/config box are colorized to match uvicorn.

### Fixed
- **Scroll jitter** — removed `position: sticky` everywhere (it fought the scroll,
  worse under CSS `zoom`): the top bar is a fixed overlay and the now-playing
  panel / action bar are normal flow. The global `zoom` is off by default for the
  same reason (use the browser's own zoom).
- Cover endpoints are now cacheable (versioned URL), so the Media Session artwork
  is no longer re-fetched every second during playback.
- Combo switching no longer throws `416 Range Not Satisfiable` / interrupts —
  the resume seek waits for metadata and is clamped inside the file.
- Datalist suggestions no longer re-open right after you pick one.
- Mobile: horizontal overflow (player + library) — content now fills the viewport;
  the player range header wraps; the now-playing mini-bar is a single row.
- Playlist sidebar: track counts align across All Tracks and playlists; the
  hover edit/delete buttons no longer overlap the count; dynamic counts are live.

## [2.2.0] - 2026-06-07

### Added
- **Music-library app shell.** A persistent top bar (Download / Library) with
  full-width, capped (~1200px) pages — the floating card/modal layout is gone.
- **Now-playing panel** in the library: cover, marquee title/artist, seek bar,
  play/pause, and prev/next that step through the current filtered list.
- **Filter & sort.** Field=value filter chips (AND-combined, across any metadata
  incl. custom tags) plus a sort selector (field + direction), on top of the
  existing full-text search.
- **Playlists** (left sidebar): "All Tracks" plus manual and **dynamic**
  (filter-defined) playlists, an inline create unit (name, optional cover,
  Manual/Dynamic, filter builder), per-track add/remove, and delete. Persisted as
  JSON sidecars under `.youtify/playlists/` (DB-indexed, rebuilt on startup).
  Endpoints: `GET/POST /playlists`, `GET/PATCH/DELETE /playlists/{id}`,
  `POST/DELETE /playlists/{id}/tracks`, `GET /playlists/{id}/cover`.
- **In-library playback** — `GET /library/{id}/audio`; play any saved track.
- **Per-track cover endpoint** `GET /library/{id}/cover`; inline covers in lists.
- **Full metadata editing** in the library: all standard fields plus arbitrary
  custom tags and cover, on a dedicated edit page.
- **Search by query** — non-URL input on the download view searches YouTube
  (`GET /yt-search`) and shows up to 10 pickable results.
- **Preview-cache cleanup** — `POST /preview-cache/clear`; a session's preview
  "mix" renders are dropped on page unload.

### Changed
- Library editing moved from modals to **in-page views** with back navigation.
- "A/B Compare" renamed to **Mixes**; history cap raised to 12.
- **Preview player rewritten to a single, reliable `<audio>` element**, replacing
  the dual-element crossfade: switching effects/mixes always applies and resumes
  the current position (brief load gap on a combo's first render).
- `GET /library` now returns `custom_fields` for client-side filter/sort.
- Cover controls are an always-visible 2-column **Upload / Reset** row.
- Removed the PayPal donation footer. App version bumped to 2.2.0.

### Fixed
- Effect/mix switches no longer randomly reset playback or fail to apply.
- `416 Range Not Satisfiable` on combo switch — the resume seek is now clamped
  inside the file and only after duration is known.
- Double audio when moving between Download and Library — the other tab's player
  is paused on switch.
- Library list rendered as one giant cover — now a proper row list.
- Filter row layout/sizing cleaned up; dynamic playlist counts compute live.

## [2.1.0] - 2026-06-06

### Added
- **Library (server-save mode).** Browse every saved track and edit it from the UI:
  a Library modal listing tracks with filter, plus per-track Edit / Effects / Delete.
  Endpoints: `GET /library`, `GET /library/{id}`, `PATCH /library/{id}`,
  `POST /library/{id}/reprocess`, `DELETE /library/{id}`, `POST /library/rebuild`.
- **Rebuildable SQLite metadata index** with normalized artist/genre tags and an
  EAV store for arbitrary custom tags.
- **On-disk archive** under `<save-dir>/.youtify/`: a copy of each source audio
  (`originals/`) plus a per-track JSON sidecar (`meta/`). Enables effect-rebuilds
  without re-downloading, and lets the DB be rebuilt from disk if lost.
- **Tag suggestions** — `GET /suggestions?kind=artist|genre&q=` served from saved
  tracks, merged into the autocomplete alongside the existing localStorage history.
- **`--cache-dir` / `CACHE_DIRECTORY`** — separate SSD working cache + `metadata.db`
  from the HDD `--save-dir` library.
- **Server-side cover-art standardization** — all embedded art normalized to JPEG,
  aspect ratio kept (no crop), capped at ~1000px, for consistent Jellyfin display.
- **Gap-free A/B crossfade** — a dual `<audio>` setup fades a new combo in while the
  old fades out, phase-synced to avoid an echo/flam.
- **Startup ASCII banner + structured logging** (`logging`, level via `LOG_LEVEL`).

### Changed
- **A/B chips**: clicking a chip now loads the combo into the controls *and* plays it;
  the separate "load into controls" button was removed.
- **Library editing semantics**: metadata changes re-tag the MP3 in place (no
  re-download, no FFmpeg) and rename the file when name fields change; effect changes
  rebuild the MP3 from the archived original.
- **`metadata.db`** moved off the repo root to `<cache-dir>/metadata.db` and gitignored;
  it is repopulated from the sidecars on startup.
- Replaced the deprecated FastAPI `@app.on_event("startup")` with a lifespan handler.
- Improved restoration/quality processing in the audio pipeline.

### Fixed
- **A/B switching is now instant** for already-rendered combos — `/stream` no longer
  makes a per-request yt-dlp metadata call (the old 3–6s lag).
- Range-input blur no longer triggers a redundant `/silence-info` ffmpeg scan;
  silence analysis is memoized per `(video, threshold)`.
- A/B no longer spawns a duplicate "Dry (no FX)" chip identical to Original.
- DB writes use UPSERT (no orphaned/duplicate metadata rows), enforce FK cascade,
  and the `get_audio_detail` SELECT `rowcount` bug is fixed.
- Thumbnail embedding hardened (format/resolution) via cover normalization.

## [2.0.0] - 2026-02-14

### Added
- Option to save downloads directly to a server directory instead of streaming to
  the browser (`--save-dir` / `SAVE_DIRECTORY`).

### Changed
- Comprehensive README rewrite covering Python and Docker usage and configuration.
- General code polish and cleanup.

## [1.0.0] - 2026-02-01

### Added
- Initial working version: YouTube → 320 kbps MP3 with EQ presets, loudness
  normalization, enhancement modes, range select, live seekable preview, and
  ID3 + cover-art metadata embedding.

[Unreleased]: https://github.com/sakhund/youtify/compare/v2.2.3...HEAD
[2.2.3]: https://github.com/sakhund/youtify/compare/v2.2.2...v2.2.3
[2.2.2]: https://github.com/sakhund/youtify/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/sakhund/youtify/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/sakhund/youtify/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/sakhund/youtify/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/sakhund/youtify/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/sakhund/youtify/releases/tag/v1.0.0
