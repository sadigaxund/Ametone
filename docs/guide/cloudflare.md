# Reaching the Server From Outside

A Cloudflare Tunnel gives the server an HTTPS address without opening a port. Ametone's own sign-in guards it.

## Before Opening the Tunnel

1. Create the admin account first, from your home network ([Server](server.md), First Start). A server with no
   account must never be reachable from the internet.
2. Keep the server off the open network: in Compose, give the `ametone` service no `ports:` at all (the tunnel reaches
   it inside the Compose network), or bind it to this machine only (`"127.0.0.1:8000:8000"`).

## The Tunnel

Create a tunnel in Cloudflare's Zero Trust dashboard (Networks › Tunnels) with a public hostname whose service is
`http://ametone:8000`, and copy its token into an `.env` file beside `docker-compose.yml` (`TUNNEL_TOKEN=...`; keep
that file private, it is the tunnel's key):

```yaml
services:
  ametone:
    image: sakhund/ametone:latest
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    cap_drop: [ALL]
    cap_add: [CHOWN, SETUID, SETGID, DAC_OVERRIDE, FOWNER]
    volumes:
      - ./music:/music
      - ./cache:/cache
    environment:
      SAVE_DIRECTORY: /music
      PUID: "1000"
      PGID: "1000"
  cloudflared:
    image: cloudflare/cloudflared:latest
    restart: unless-stopped
    command: tunnel --no-autoupdate run
    environment:
      TUNNEL_TOKEN: ${TUNNEL_TOKEN}
```

Behind the tunnel Ametone counts sign-in tries per visitor (it reads Cloudflare's `CF-Connecting-IP`, and only from
the tunnel on its own network). The API pages are off unless `AMETONE_API_DOCS=1`.

## Cloudflare Access

Access's login page stops the Android app, the web client and guests. If the address is behind Access, add a **Bypass**
policy (Include: Everyone) for it, or for `your.domain/share/*` only when you keep Access for yourself. Apps can also
send an Access service token: give the address its **Extra Headers** (Settings › Library) with the Cloudflare Access
preset.

## Rate Limit

Under Security › WAF › Rate limiting rules, add a rule for URI Path starting with `/auth/`, for example 20 requests a
minute per IP, action Block for 10 minutes. Ametone slows password and pairing-code guessing on its own; the rule stops
floods before they reach your server.

## Share Links

A Shared list opens at `<Public Address>/share/<name>/`; guests only ever load paths under `/share/`. Set
Settings › Sharing › **Public Address** to the tunnel's address, so copied links use it.

A shared list is a copy of what you shared, so changing the playlist later does not change it. Turn on **Keep Up to
Date** when you share a playlist, Favorites or a group from Browse, and people with the link always see it as it is now.

**Cache:** under Caching › Cache Rules, add a rule for URI Path matching `/share/*/api/audio/*` or `/share/*/api/cover/*`
or `/share/*/api/playlist-cover`, with **Eligible for cache** and Edge TTL **Use cache-control header if present**.
Each track then leaves your server once per Cloudflare location, not once per guest.

Copies already at the edge outlive a link you end (the page and the track list stop at once; a track a guest already
had the address of keeps playing from the cache). To end that too, purge the cache for the link's addresses
(Caching › Configuration › Custom Purge, prefix `your.domain/share/<name>/`).
