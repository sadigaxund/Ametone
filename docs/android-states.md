# The Android App: States and Transitions

The final design after phase 9 (docs/plan.md 5b), updated 2026-12-05 for the one Music Folder (15.4b).

## States

| State | What the user sees |
|---|---|
| **A. Fresh install** | Already the phone library, empty, with two buttons: Choose Music Folder, Connect to a Server. No sign-in page. |
| **B. Phone library** | The tracks in the one Music Folder (choosing another replaces it; files stay where they are); untagged files in Unresolved. Imports are copied into it. Library, Stats and Settings (with Backup) work; tag edits go into the files. Effects, link import and Shared say they need a server. |
| **C. Connecting** | The connect page: server address, name and password, and "Use This Phone's Library" to go back. |
| **D. On a server, sign-in off** | The server's library. Import, Shared, effects and Stats are the server's. No picture in the header. A Music Folder, if chosen, is the sidebar's On This Phone, with Upload. |
| **E. On a server, signed in** | Like D, plus the picture menu (Account, Sign Out). This account's own playlists, Favorites and stats. |
| **F. Signed out** | The server asks for sign-in again (session ended, password changed elsewhere, Sign Out). The sign-in page, with the way back to the phone library. |
| **G. Server unreachable** | The app knows the server but it does not answer: the server's library from memory with a banner (Retry), kept tracks play, the rest greyed; Favorites, plays, tag and playlist changes wait and are sent when it answers (built 2026-12-04). |

## Transitions

| From | Action | To |
|---|---|---|
| A | Choose Music Folder (the empty Library or Settings › Library) | B |
| A, B | Connect to a Server | C |
| C | Address answers, no sign-in on the server | D |
| C | Address answers, name and password right | E |
| C | Wrong address or password | C, with the reason |
| C | Use This Phone's Library | B (A if no Music Folder) |
| D | An admin turns sign-in on from this phone (Settings › Account) | E |
| D | Someone turns sign-in on from another device | F |
| E | Sign Out, or the session ends | F |
| F | Sign in | E |
| D, E | Settings › Library › Use Phone Library | B |
| D, E | The server stops answering | G |
| G | The server answers again (on the next start or a retry) | D or E |

## What Stays Where

- The phone library (the Music Folder, tags edited on the phone, playlists, Favorites, pins, plays) lives in the app. It stays when the app connects to a server, and comes back with "Use Phone Library".
- The server's data stays on the server. Nothing moves between the two yet.
- The Music Folder keeps its files where they are (read and write permission the user grants). Android's own backup keeps the phone library's data, and Settings › Library › Backup exports or imports it as a file.

## Answered (2026-12-04)

1. Uploading a phone library to a server: no syncing. A phone file reaches the server only by importing it while connected (docs/plan.md 9b; 9c, placeholders in server playlists, waits for the owner).
2. G: the app shows the server's library from memory, plays what is kept on the phone and greys out the rest; changes made meanwhile are sent on reconnect (merge rules in docs/plan.md 9b).
3. Tag edits on the phone will be written into the files (9b).
