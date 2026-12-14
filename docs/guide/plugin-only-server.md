# Plugin-Only Server

A server without a music folder: Import's effects, previews and source plugins run on it, and each finished file goes
back to the device that asked (a browser downloads it; the Android app copies it into its Music Folder). Nothing is
kept on the server but its cache.

```yaml
services:
  ametone:
    image: sakhund/ametone:latest
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    cap_drop: [ALL]
    cap_add: [CHOWN, SETUID, SETGID, DAC_OVERRIDE, FOWNER]
    ports:
      - "8000:8000"
    volumes:
      - ./cache:/cache
    environment:
      # No SAVE_DIRECTORY: no library.
      PUID: "1000"
      PGID: "1000"
```

The first start is as for any server ([Server](server.md), First Start): an admin account with the setup code, or
Continue without accounts for one that stays at home. Source plugins: Settings › Plugins ([Plugins](plugins.md)).

To let other people use it, add them in Settings › Users as **Editor** (a Listener may not import). Each finished file
goes to the person who made it, and only admins change plugins and users. For access from outside your home, use HTTPS:
[Cloudflare](cloudflare.md) or [HTTPS](https.md).

Use it from a browser at its address, or from the Android app: [Android App With a Plugin-Only Server](android-with-plugin-only-server.md).
