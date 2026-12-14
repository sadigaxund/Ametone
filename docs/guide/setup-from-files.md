# Set Up From Files

A server that starts ready, with no setup card: for Compose files kept in Git, NixOS or Ansible, or a server nobody
opens in a browser first.

**The admin account** comes from `AMETONE_ADMIN_USER` and its password: simply `AMETONE_ADMIN_PASSWORD`, or a file
holding it (`AMETONE_ADMIN_PASSWORD_FILE`, a Docker secret, say; it wins when both are set). It is made at the first
start, while the server has no accounts; an account that exists is never changed from here.

The plain way is the easy one:

```yaml
    environment:
      AMETONE_ADMIN_USER: admin
      AMETONE_ADMIN_PASSWORD: change-me-later
```

The password is only read at that first start, but it stays visible in the Compose file and in `docker inspect`. So
once the server runs, change it in Settings › Account and delete the line (the log reminds you). The file way below
keeps it out of both.

**Extra headers** for a server that uses another server's library (`REMOTE_URLS`): `AMETONE_REMOTE_HEADERS_FILE` names
a JSON file of headers per address. They win over the ones saved in Settings, which lists their names but cannot edit
them.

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
      - ./music:/music
      - ./cache:/cache
    environment:
      SAVE_DIRECTORY: /music
      PUID: "1000"
      PGID: "1000"
      AMETONE_ADMIN_USER: admin
      AMETONE_ADMIN_PASSWORD_FILE: /run/secrets/ametone_admin
    secrets:
      - ametone_admin
secrets:
  ametone_admin:
    file: ./admin-password.txt   # one line: the password (at least 8 characters)
```

The headers file, for a server with `REMOTE_URLS: https://music.example`:

```json
{ "https://music.example": { "CF-Access-Client-Id": "<id>.access", "CF-Access-Client-Secret": "<secret>" } }
```

Every other setting is an environment variable too: [Configuration](configuration.md).
