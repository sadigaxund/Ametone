# Web Client

The full web app on any static host (Cloudflare Pages, GitHub Pages, a plain web server), pointed at your server. Use
it when the server shows no page of its own ([API Only](api-only.md)), or to keep the page on a separate address.

```sh
git clone https://github.com/sadigaxund/Ametone.git && cd Ametone/frontend
npm ci && npm run build:client    # writes dist-client/
```

Upload `dist-client/`. The page asks for your server's address on its sign-in page and signs in like the Android app.
Offline copies belong to the static site's address.

The server must be on HTTPS (a page on HTTPS cannot reach a plain http address): see
[Reaching the Server From Outside](cloudflare.md). Cloudflare Access in front of the server stops the client (it cannot
pass Access's login page), so let Ametone through it as described there.

Keys, and moving with the arrows after Tab: [Keyboard](server.md#keyboard).
