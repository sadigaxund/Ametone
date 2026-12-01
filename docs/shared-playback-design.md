# Shared playback across devices (draft, not locked)

What you hear is one playback, shared by every open Youtify (desktop app, phone, browser tabs). Any device shows
what is playing and can control it; a device you press play on becomes the one that makes the sound. Like Spotify
Connect, without the cloud: the library server is the judge.

## Rules

- **One playback, held by the server** that owns the library: track, list and play order, queue, position (with the
  time it was measured), playing or paused, shuffle, repeat, the active device, and a version number.
- **One device makes sound.** The others are remotes: they show the same player, and their controls act on the
  active device.
- **Using a player control on a device makes it active** (play, a track, Previous, Next, seek, Shuffle, Repeat).
  Opening the app, browsing or editing does not, so picking up the phone never steals the music. Pause is a control
  too: it moves the focus but nothing starts.
- **No silence on a switch.** The new device loads the track at the shared position and is ready to play before the
  old one stops (see "Handover"). A switch that fails leaves the old device playing.
- **No double audio for long.** At most the few hundred milliseconds of the handover.
- **Stats count once.** Only the active device reports listens.

## Server

- `playback.py` on the library owner: the session above, in memory, plus the device list (id, name, kind, last
  seen). Lost on restart, like a paused player.
- `GET /playback/events` (server-sent events): the full state on connect, then every change; a ping every 15 s.
  A device that drops the connection is gone after 20 s.
- `POST /playback/report` (active device only): position and playing every 5 s and on every change. The server
  takes it as fact (the active device knows best where it is), even after a network gap.
- `POST /playback/command`: `{device, version, op, ...}` with op = play, pause, seek, next, previous, load (list,
  start), shuffle, repeat, take. A command based on an old version is refused (the device has already got the newer
  state from the stream and the user can press again), so two devices can never both think they are active.
- Remote mode: the desktop backend passes `/playback/*` through to the owner (the stream included).

## Handover

1. Phone (remote) presses Play: `take` with the current version.
2. Server marks the phone **incoming** (version + 1); everyone sees it.
3. Phone loads the track at the shared position (position + time since the last report), waits until it can play.
4. Phone starts, faded in over 150 ms, and reports **started**.
5. Server makes the phone active (version + 1); the desktop gets the event and fades out over 150 ms.
6. If step 4 does not come within 8 s (no network, track not loadable), the server drops the incoming mark and the
   desktop keeps playing; the phone shows "Could not play here".

## Edge cases

- **Active device loses the network:** it keeps playing on its own. Remotes show "Desktop is not answering" after
  20 s and offer Play here. When it comes back, its report brings the server up to date, unless another device took
  over meanwhile; then it gets the newer state and stops.
- **Two tabs in one browser:** each tab is its own device ("Firefox, tab 2"), so only one of them plays.
- **Offline phone:** plays locally, as today; it joins the shared playback when it reconnects (and does not take over
  by itself).
- **Nothing active** (all closed): the last state stays on the server; the next device to press play resumes it.

## UI

- A device button in the player opens the device list: each device with its kind and a dot, "This device" marked,
  the active one highlighted; choosing one moves the music there.
- When another device plays, this device's player shows it (options in the mock).
- Settings › Display: This Device's Name (default from the browser or computer name).

## Build order (after the mock is picked)

1. Server session, events stream and commands; remote-mode pass-through; a check script with two fake devices.
2. Player: remote state, commands, handover, reports; stats from the active device only.
3. UI: device button and list, remote view, device name setting.
4. Proof: two browsers and the desktop app switching back and forth with a click track on a null sink: no silence
   over 50 ms, overlap under 300 ms, no device stuck as active.
