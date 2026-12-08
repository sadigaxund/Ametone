# Set Up From Files

A server that starts ready, with no setup card: for Compose files kept in Git, NixOS or Ansible, or a server nobody
opens in a browser first.

**The admin account** comes from `AMETONE_ADMIN_USER` and a file holding the password (`AMETONE_ADMIN_PASSWORD_FILE`;
never the password itself in the environment). It is made at the first start, while the server has no accounts; an
account that exists is never changed from here (change its password in Settings › Account).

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
