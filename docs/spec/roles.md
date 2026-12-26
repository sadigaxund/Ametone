# Roles

Who may see and do what. The server enforces it (`need()` in `backend/ametone/app.py`).

## Rules

- **ROL-01** Three roles: **Listener** plays, **Editor** also changes the music, **Admin** also changes the server. Each has everything the one before it has.
- **ROL-02** The server decides. Every request is checked there, whatever the page shows. The page only hides.
- **ROL-03** What a role cannot use is not shown: no greyed-out fields, no "only an admin can" notes.
- **ROL-04** The music, its details and the Browse pictures are shared by everyone on the server. Playlists, Favorites, plays, stats, pins, Looks, EQ profiles and share links are each person's own, and no role sees another person's, admins included.
- **ROL-05** A new action, screen, setting or route gets its line in the tables below in the same commit that adds it. When nothing is decided, it starts as admin only and the owner is asked.
- **ROL-06** New people start as Listener, on a server without a library as Editor (there is nothing to listen to there, SET-50). The last admin stays an admin and cannot be removed, and nobody removes their own account.
- **ROL-07** A role is the same in every app: the server's web page, the Android app and the desktop app on a server show the same things. Connected to a server, the desktop app goes by your role there; this computer's own things (its plugins, its server list) stay yours.

**No role applies** (everything is allowed) with sign-in off, in the desktop app with a folder on this computer, and to music that only lives on your own phone.

## The tables

**Yes**: sees it and can use it. **–**: cannot, and does not see it.

### Listening and your own things

| | Listener | Editor | Admin |
|---|---|---|---|
| Library, Browse, search, filter, sort, play, queue | Yes | Yes | Yes |
| Your playlists, Favorites, pins, stats, stories | Yes | Yes | Yes |
| Study, with the time studied per account | Yes | Yes | Yes |
| Your Looks and EQ profiles | Yes | Yes | Yes |
| Share links: make (from a list or the + on Shared), edit, Keep Up to Date, end | Yes | Yes | Yes |
| Keep Offline | Yes | Yes | Yes |
| Save File, Save to Music Folder | Yes (1) | Yes | Yes |
| Open with Ametone (Android): play a file | Yes | Yes | Yes |
| Your devices: move playback between them, Standalone, control one from another | Yes | Yes | Yes |
| Sending what was done while the server was away (`POST /changes`) | Yes, without edits of details | Yes | Yes |

### The shared music

| | Listener | Editor | Admin |
|---|---|---|---|
| Import: links, search, files, effects, saving, the import queue | – | Yes | Yes |
| Edit details and cover (Adjust too), effects of a saved track | – | Yes | Yes |
| Batch edit | – | Yes | Yes |
| Set, adjust or remove a Browse picture | – | Yes | Yes |
| Search Details, see a track's History and bring values back | – | Yes | Yes |
| Make a Browse group, or remove an empty one | – | Yes | Yes |
| Upload a phone's music to the server | – | Yes | Yes |
| Unresolved, Move to Unresolved (`POST /library/set-aside`) | – | Yes | Yes |
| Delete (moves to the Trash) | – | Yes | Yes |
| A track whose file is not found: Look Again (`POST /library/look`), Remove, the message about lost files | – | Yes | Yes |
| Trash: see and restore | – | Yes | Yes |
| Trash: delete for good, empty | – | – | Yes |

### Settings

| | Listener | Editor | Admin |
|---|---|---|---|
| Display, Ambience, Playback | Yes | Yes | Yes |
| Library: Daily Stories, Library Opens On, this device's name | Yes | Yes | Yes |
| Library: Tag Separator, Public Address | – | – | Yes |
| Library: Servers, on a server that uses another one | – (2) | – (2) | Yes |
| Storage & Offline (this device) | Yes | Yes | Yes |
| Server Storage, with Look for New Files and Rebuild | – | – | Yes |
| Plugins | – | – | Yes |
| Account: picture, password, Connect a Device, signed-in devices | Yes | Yes | Yes |
| Users: add, role, new password, remove | – | – | Yes |

### Without an account

| | Someone with a share link |
|---|---|
| Play that list, search and sort in it, heart its tracks | Yes |
| Save its files | Only when the link has Allow Download |
| Anything else on the server | – |

Notes:

1. Everyone with an account may save tracks as files. A switch per person comes later, if it is ever needed.
2. Where the library of a server that uses another one is (its addresses in `/config`, `GET /remote/servers`) is read by that server's admins only. The address share links are made with is not hidden: it is in every link.
