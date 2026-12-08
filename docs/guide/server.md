# Server

One server owns the library: your music folder. It serves the web app at its address, so every browser opens the same
library, and the desktop and Android apps connect to it.

## Install

**Docker Compose.** Save this as `docker-compose.yml` (it is also attached to every release), set the two host paths
and your user and group ids (`id -u`, `id -g`), then run `docker compose up -d`.

```yaml
services:
  ametone:
    image: sakhund/ametone:latest
    container_name: ametone
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    cap_drop: [ALL]
    cap_add: [CHOWN, SETUID, SETGID, DAC_OVERRIDE, FOWNER]
    ports:
      - "8000:8000"
    volumes:
      - ./music:/music      # your library; its .ametone/ folder lives inside
      - ./cache:/cache      # working files and the index; its own folder, never shared
    environment:
      SAVE_DIRECTORY: /music
      PUID: "1000"
      PGID: "1000"
```

**Docker.**

```sh
docker run -d --name ametone -p 8000:8000 \
  -v /path/to/music:/music -v /path/to/cache:/cache \
  -e SAVE_DIRECTORY=/music -e PUID=$(id -u) -e PGID=$(id -g) \
  sakhund/ametone:latest
```

**Python** (3.11 or newer, and ffmpeg):

```sh
git clone https://github.com/sadigaxund/Ametone.git && cd Ametone
(cd frontend && npm ci && npm run build)
pip install .                               # the server's Python packages
python backend/main.py --save-dir ~/Music   # from the checkout, so it finds the built page
```

The container never runs as root: `PUID` and `PGID` must be the owner of the music folder, not 0.

## First Start

Open `http://<server>:8000` in a browser on your home network. A fresh server shows only a setup card:

1. Find the setup code in the server's log (`docker logs ametone`, or the terminal). It is new at every start.
2. Create the admin account with it. Sign-in is now on.

**Continue without accounts** (with the same code) runs the server with no sign-in instead. It then answers only on
home names (IP addresses, `localhost`, `.local`, `.lan` and the like); an admin can still be made later in
Settings › Account. To skip the card altogether, see [Set Up From Files](setup-from-files.md).

## Accounts

The admin adds people in Settings › Users:

- **Editor**: imports, edits and deletes tracks.
- **Listener**: plays, with their own playlists, Favorites, stats and share links.

The music is shared by everyone; playlists, Favorites, plays and share links are each account's own. Deleted tracks
wait 30 days in the Trash. A phone or another computer signs in with a password, or with a code from
Settings › Account › Connect a Device.

## Links and Search

The server imports audio files on its own. Links and search come from source plugins: see [Plugins](plugins.md).
The Internet Archive's openly licensed music comes with it.

## HTTPS

Serve Ametone over HTTPS (`tailscale serve`, a reverse proxy with a certificate, or a
[Cloudflare Tunnel](cloudflare.md)). Phones then get lock-screen controls, offline copies and the home-screen install.

## Next

- [Configuration](configuration.md) for cache sizes and every other setting.
- [Backup and Restore](backup-and-restore.md): back up the music folder, `.ametone/` included.
