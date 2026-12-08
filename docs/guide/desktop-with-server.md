# Desktop App With a Server

The desktop app shows your server's library. Imports and effects run on the computer and the finished track is sent
to the server; offline copies are kept on the computer, so the library plays without the server too.

1. Install the app ([Desktop App](desktop.md)).
2. At the first start choose **Ametone Server** (later: Settings › Library › Location).
3. Add the server's address under Settings › Library › Servers. Add more than one (home address first, internet
   address second): the app uses the first that answers, and moves back home when it can.
4. When the server has sign-in on, **Sign In to the Server** appears in Settings › Library. Sign in once; the computer
   keeps the session.

Behind a login proxy (Cloudflare Access), open the address and add its **Extra Headers** (the Cloudflare Access preset
fills in the header names). They can also come from a file: [Set Up From Files](setup-from-files.md).

**Offline:** Settings › Storage & Offline chooses what this computer keeps. While the server is away the app says so,
plays what it keeps, and sends Favorites, plays and tag edits when the server answers again.
