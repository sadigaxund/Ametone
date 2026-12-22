# HTTPS

Ametone serves plain HTTP. HTTPS comes from whatever sits in front of it, so you are not tied to any service: pick
one of the three ways below.

## When You Need It

- **Reaching the server from outside your home.** Over plain HTTP your password and session cross the internet
  unencrypted. Anything reachable from outside should be HTTPS.
- **A browser on a phone or computer** (not the apps) only gets these on an HTTPS address: offline copies, installing
  to the home screen, lock-screen controls and the share sheet. Browsers allow them only on secure addresses (HTTPS
  or `localhost`), so a page at `http://192.168.1.10:8000` plays music but keeps nothing offline.
- **The Android and desktop apps** have all of it over plain HTTP too: at home, HTTP is enough for them.

Create the admin account before the server is reachable from outside ([Server](server.md), First Start).

## Three Ways

| Way | Reachable by | You need |
|---|---|---|
| [Cloudflare Tunnel](cloudflare.md) | Anyone, at your domain | A domain on Cloudflare. No open ports; traffic passes through Cloudflare. |
| Tailscale | Your own devices only | Tailscale on the server and your devices. Nothing public. |
| Your own domain | Anyone, at your domain | Ports 80 and 443 forwarded to the server, and a name pointing at your public IP. |

## Tailscale

On the server's machine, with Ametone on port 8000:

```sh
tailscale serve --bg 8000
```

It prints an address like `https://server.your-tailnet.ts.net`, with a real certificate. Open that on any device in
your tailnet.

## Your Own Domain

1. Point a name at your public IP: a domain you own (an A record), or a free dynamic-DNS name if your IP changes.
2. Forward ports 80 and 443 on your router to the server.
3. Put Caddy in front of Ametone. It gets and renews the certificate by itself. Beside `docker-compose.yml`, a
   `Caddyfile`:

   ```
   music.example.com {
       reverse_proxy ametone:8000
   }
   ```

   and in `docker-compose.yml`, give `ametone` no `ports:` and add:

   ```yaml
     caddy:
       image: caddy:2
       restart: unless-stopped
       ports: ["80:80", "443:443"]
       volumes:
         - ./Caddyfile:/etc/caddy/Caddyfile:ro
         - ./caddy-data:/data
   ```

   Without Docker, the same `Caddyfile` with `reverse_proxy localhost:8000`.
4. Open `https://music.example.com`.

Ametone reads the visitor's address from the proxy (`X-Forwarded-For`, or Cloudflare's own header), so its limits on
guessing passwords count each visitor separately. It believes those headers only from a proxy on the same machine or
home network.

## After Any of Them

- Settings › Library › **Public Address**: the HTTPS address, so copied share links use it.
- Settings › Library › **Proxies** (**Server** in the Android app): add the HTTPS address beside the home one; the apps use whichever
  answers.
- Plugins install from the server's own machine, or by an admin when sign-in is on; never by a visitor through the
  proxy.
