# Ametone Guide

Pick the setup that fits, follow its page, and come back here for the rest. These pages are copied to the project's
wiki at each release.

## Setups

| Setup | What you get | Page |
|---|---|---|
| A server | One server owns the library and serves the app to every browser, phone and computer. | [Server](server.md) |
| A server without a library | Imports with effects and plugins, rendered on the server; the files go back to the device. | [Plugin-Only Server](plugin-only-server.md) |
| A server for apps only | No web page at the server's address; the apps and share links still work. | [API Only](api-only.md) |
| The desktop app on its own | A library in a folder on one computer; the app runs its own private server. | [Desktop App](desktop.md) |
| The desktop app with a server | Your server's library on the computer, with copies kept for offline listening. | [Desktop App With a Server](desktop-with-server.md) |
| The Android app on its own | The music in one folder on the phone: play, tag and import, no server. | [Android App](android.md) |
| The Android app with a server | Your server's library on the phone, beside the phone's own Music Folder. | [Android App With a Server](android-with-server.md) |
| The Android app with a plugin-only server | The phone's library, with the server's effects and plugins for imports. | [Android App With a Plugin-Only Server](android-with-plugin-only-server.md) |
| The web app on another host | The full app on a static site, asking for your server's address. | [Web Client](web-client.md) |

## Everything Else

- [HTTPS](https.md): when you need it, and three ways to get it (Cloudflare, Tailscale, your own domain).
- [Reaching the Server From Outside](cloudflare.md): a Cloudflare Tunnel, sign-in, share links and caching.
- [Set Up From Files](setup-from-files.md): the admin account and extra headers from files, no setup card.
- [Configuration](configuration.md): every setting and environment variable.
- [Backup and Restore](backup-and-restore.md): what to keep, and how to bring it back.
- [Study](study.md): the timer with rounds, breaks and radio.
- [Plugins](plugins.md): links and search from source plugins, and [Writing a Plugin](writing-a-plugin.md).

## Words Used Here

- **Library**: your music folder. Its hidden `.ametone/` folder keeps each track's details, playlists, accounts,
  stats and share links. Back it up.
- **Cache**: working files, the database index, settings and plugins. Mostly rebuilt when lost; keep it as a volume
  ([Server](server.md), Two Folders).
- **This Device**: copies a browser or app keeps for offline listening.
