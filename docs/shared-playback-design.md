# Shared playback across devices

Locked 2026-12-02. Mock: https://claude.ai/artifact/QtwFnwGSu7vzVZctoTeE2R (picked: D1, handover as in section 2).

What you hear is one playback, shared by every open Ametone (desktop app, phone, browser tabs). Any device shows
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
- `POST /playback/take` `{device, version}`, `POST /playback/started` `{device, ...state}`, `POST /playback/cancel`,
  `POST /playback/transfer` `{device, target, version}` (the device list asks another device to take over; it shows as
  `ask` in the state and the target does the handover itself, within 8 s).
  The server does not interpret player commands: a control used on a non-active device becomes a handover, and that
  device works out the new state itself (next track in the shared order, a seek, paused) and reports it with
  `started`. A take based on an old version is refused (409, with the current state), so two devices can never both
  think they are active. The play list travels apart: `list_version` in the state, `GET /playback/list`.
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

- **D1:** a device button (speaker) in the player's small row, beside Sleep and Up Next. It opens the device list:
  each device with its kind icon and a dot (green: connected), "This device" marked, the playing one highlighted with
  "Playing now" and a moving bars glyph; choosing one moves the music there.
- When another device plays, the device button is pink and one pink line under the artist says "Playing on <name>"
  with the device's icon. Nothing else in the player changes.
- Settings › Display: This Device's Name (default from the browser or computer name).

## Build order (after the mock is picked)

1. Server session, events stream and commands; remote-mode pass-through; a check script with two fake devices.
2. Player: remote state, commands, handover, reports; stats from the active device only.
3. UI: device button and list, remote view, device name setting.
4. Proof: two browsers and the desktop app switching back and forth with a click track on a null sink: no silence
   over 50 ms, overlap under 300 ms, no device stuck as active.

## Checklist

**1. Server**
- [x] `playback.py`: session (track, list, order, queue, position + time, playing, shuffle, repeat, active, incoming, version) and devices
- [x] `GET /playback/events` (SSE, state on connect, ping 15 s, device gone after 20 s)
- [x] `POST /playback/report` (active device) and `POST /playback/command` (version check; take, started, play, pause, seek, next, previous, load, shuffle, repeat)
- [x] Handover: incoming mark, started makes it active, 8 s timeout keeps the old device
- [x] Remote mode passes `/playback/*` through (stream included)
- [x] Check script with two fake devices (`backend/tests/playback_check.py <url>`, 18 checks, also through a remote-mode backend)

**2. Player**
- [x] Device id and name; events stream; remote state shown when another device is active
- [x] Controls on a remote device take over (play, pause, Next, Previous, seek, a track, queue edits, Shuffle, Repeat)
- [x] Handover: load at the shared position, 150 ms fades, report started; old device fades out on the event
- [x] Active device reports every 5 s and on changes; listens only from the active device (a mirroring device makes no sound, so it reports none); closing or reloading the playing tab reports it paused at once (beacon)
- [ ] Lost connection: keep playing; reconnect brings the server up to date unless another device took over (written, not yet proven by a test)

**3. UI**
- [x] D1 device button and list; pink "Playing on" line
- [x] "Could not play here" and "<device> is not answering" states
- [x] Settings › Display: This Device's Name

Two-browser UI check (scratch `p25/shared.mjs`, 14 checks): play, mirror, Next takes over, Pause elsewhere, the device list, closing the playing tab. `localStorage["ametone.shared"]="off"` keeps a device out of sharing (tests of the solo player use it).

**4. Proof**
- [ ] Two browsers + the desktop app switching with a click track on a null sink: no silence over 50 ms, overlap under 300 ms, never two active
