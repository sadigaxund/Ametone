# Backup and Restore

## What to Keep

- **The music folder, `.ametone/` included.** It is the whole library: the audio files, and in `.ametone/` each
  track's details and original, playlists, accounts and sign-ins (`auth.json`), stats, share links, pins, Looks and the
  Trash. Back it up like any folder (restic, Borg, rsync, your NAS's snapshots).
- **From the cache folder, three things:** `settings.json` (what you changed on the Settings page), `server_id` (the
  apps know the server by it) and `plugins/` (or keep `AMETONE_PLUGINS` in your Compose file, and they reinstall). The
  rest (the index, hot, Compact and preview copies) is rebuilt from the library, so backing up the whole cache is
  fine but not needed.

Small edits (titles, plays, playlist changes) wait on the cache disk for up to 15 minutes before reaching the music
folder (`LIBRARY_WRITE_DELAY`), so the music disk can sleep. Stopping the server writes them all, so for a complete copy
stop it first, copy, and start it again:

```sh
docker stop ametone
# copy the music folder, and from the cache folder settings.json, server_id and plugins/
docker start ametone
```

A snapshot of a running server is fine too: at worst it misses the last minutes of edits.

## Restore

1. Put the music folder back where it was, owned by the same user (`PUID`, `PGID`): `chown -R 1000:1000 music`.
2. Put back `settings.json`, `server_id` and `plugins/` into the cache folder, if you kept them.
3. Start the server. The index rebuilds itself from `.ametone/` on the first request.

If `.ametone/auth.json` comes back damaged or unreadable (another owner, a partial copy), Ametone keeps sign-in on and
lets nobody in, rather than opening the server to anyone: it says so in the log and on the sign-in page. Fix the file's
owner or restore it again; it is read on the next request.

A restored library may miss some music files: their tracks stay, marked "File not found", and come back by themselves
when the files do.

## When a File Cannot Be Read

Any other file in `.ametone/` that the server cannot read (the wrong owner, a cut-off copy) is never written over. It is
renamed to `<name>.unreadable-<date>` beside its old place, and the log says so.

**Stats** also keep copies of their own in `.ametone/stats/copies/`: one a day for a week, then one a month for a year.
After an unreadable stats file the server goes on from the newest copy, and the Stats page says what happened. To use
another copy, or the old file once it is readable again: stop the server, put it in place as
`.ametone/stats/stats.json`, and start the server.

To start your stats over on purpose, stop the server, delete the whole `.ametone/stats` folder (every account's stats
are in it), and start the server. The plays counted on each track stay.

## The Apps

- **Desktop app with its own folder:** the folder is the library; back it up as above. The app's own files
  (`~/.config/ametone-desktop`) hold offline copies and settings only.
- **Android app on its own:** Android's backup keeps the app's library (playlists, Favorites, plays, tag edits);
  Settings › Library › Backup › Export also saves it to a file, and Import brings it back. The music files are in your
  Music Folder: back them up with the phone's files.
- **Apps with a server:** everything lives on the server; offline copies come back by themselves.
