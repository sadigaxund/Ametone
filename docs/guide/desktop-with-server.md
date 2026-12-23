# Desktop App With a Server

The desktop app shows your server's library. Imports and effects run on the computer and the finished track is sent
to the server; offline copies are kept on the computer, so the library plays without the server too.

1. Install the app ([Desktop App](desktop.md)).
2. At the first start choose **Ametone Server** (later: Settings › Library › Connect to Server, or Location when the app
   uses a folder).
3. Type the server's address. Behind a login proxy (Cloudflare Access), open **Extra Headers** and add what it asks for:
   the Cloudflare Access preset fills in the header names.
4. When the server has accounts, sign in with your name and password, or with a code from a device that is signed in
   (Settings › Account › Connect a Device there). The computer stays signed in.

The Library opens. When something is wrong, the dialog says what, and nothing is changed before it worked. When the
server signs the computer out, because the password changed or the device was removed, the app asks again by itself.

**More addresses:** add the same server's other addresses under Settings › Library › Proxies (home address first,
internet address second). The app uses the first that answers and moves back home when it can. To use a different
server, remove the addresses, then connect to the new one.

What you can do is what your account may do on that server. Extra headers can also come from a file:
[Set Up From Files](setup-from-files.md).

**Offline:** Settings › Storage & Offline chooses what this computer keeps.
A track kept with its playlist, album, artist or Favorites says so in
its menu ("Kept with …"); to let it go, stop keeping that list or take the track out of it. While the server is away the app says so,
plays what it keeps, and sends your changes (Favorites, plays, tag edits, playlists, pins, Looks, Shared lists, the Trash) when the server answers again. Every player button works on this computer alone
meanwhile, and Play goes on from the position on screen. If two devices played meanwhile, the one where you pressed
Play last goes on when the server is back.

**Several people on one account:** turn on Settings › Playback › **Standalone** on a device that should have its
own player, for example a TV at home or a car. It then plays its own music, and neither stops nor is stopped by your
other devices. Playlists and Favorites stay shared, and its listening still counts in your stats. To control it
from another device, see [One Device as the Remote](server.md#one-device-as-the-remote).
