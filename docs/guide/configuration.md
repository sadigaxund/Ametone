# Configuration

Settings come from the command line, then environment variables, then the Settings page. A value set by environment
shows on the page read-only.

| Flag | Environment | Default | Effect |
|---|---|---|---|
| `--save-dir` | `SAVE_DIRECTORY` | none | The music library. Without it the server keeps no library ([Plugin-Only Server](plugin-only-server.md)). |
| `--cache-dir` | `CACHE_DIRECTORY` | `~/.cache/ametone` | Working files and the index. `/cache` in Docker. |
| | `HOT_CACHE_GB` | `2` | Cache space for favourite and recent tracks, so the music disk can sleep (only when the cache is on another drive). |
| | `PREVIEW_CACHE_GB` | `2` | Space for rendered effect previews. |
| | `LIBRARY_WRITE_DELAY` | `15` | Minutes small edits (titles, plays, playlists) wait on the cache disk before they reach the music disk together; sooner when it is awake anyway. `0` writes each at once. |
| | `LIBRARY_WRITE_BATCH` | `50` | Write the waiting edits once this many have collected. |
| | `REMOTE_URLS` | none | Use another Ametone server's library: its addresses, tried in order, comma-separated. This server is then a client: it serves its own web page only, and apps and other servers connect to the library's server instead. |
| | `REMOTE_ACCESS_ID`, `REMOTE_ACCESS_SECRET` | none | A Cloudflare Access service token for those addresses. |
| | `AMETONE_REMOTE_HEADERS_FILE` | none | Extra headers per address from a file ([Set Up From Files](setup-from-files.md)). |
| | `AMETONE_PLUGINS` | none | Source plugins to have, separated by spaces (not commas): package names (`name==1.2.0` for a set version) or Git and zip links ([Plugins](plugins.md)). |
| | `AMETONE_NO_DEFAULT_PLUGINS` | `0` | `1`: no Internet Archive plugin on the first start. |
| | `AMETONE_NO_PLUGIN_UPDATE` | `0` | `1` skips looking for plugin updates (a server without internet). `YTDLP_AUTO_UPDATE=0` does the same. |
| | `AMETONE_ALLOW_PLUGIN_INSTALL` | `0` | `1` lets Settings › Plugins add, update and remove plugins from any device (that runs code on the server; until an admin exists it is allowed only from the server's own machine). |
| | `AMETONE_SETUP_CODE` | random | The first start's one-time code. Without it a new one is printed in the log at every start. |
| | `AMETONE_ADMIN_USER`, `AMETONE_ADMIN_PASSWORD` or `AMETONE_ADMIN_PASSWORD_FILE` | none | The admin at the first start, no setup card ([Set Up From Files](setup-from-files.md)). |
| | `AMETONE_AUTH` | on | `off`: no accounts and no setup card (for a server that stays at home). An admin can still be made in Settings › Account. |
| | `AMETONE_ALLOWED_HOSTS` | none | With sign-in off the server answers only on home names (IP addresses, `localhost`, single names, `.local`, `.lan`, `.home.arpa`, `.internal`) and its Public Address. List other names here, comma-separated. |
| | `SERVE_UI` | `1` | `0`: no web page at the server's address ([API Only](api-only.md)). |
| | `AMETONE_API_DOCS` | `0` | `1` turns on the API pages (`/docs`, `/redoc`, `/openapi.json`). |
| | `PUID`, `PGID` | `568` | Docker: the user and group that own written files (never `0`). |
| | `LOG_LEVEL` | `INFO` | Log detail. `DEBUG` also logs one line per request (off otherwise, they are most of a log). |
| | `AMETONE_LOG_FILE` | none | Also log to this file, rotated at `AMETONE_LOG_MAX_MB` (the desktop app sets it to its `backend.log`). |
| | `AMETONE_LOG_MAX_MB` | `10` | Size at which the log file rotates. |
| | `AMETONE_LOG_KEEP` | `3` | How many old log files are kept (`.1`, `.2`, ...). |
| `--port`, `--host` | | `8000` | Where the server listens (Python; the Docker image listens on 8000). |
| `--demo` | | | A made-up library with a year of listening, kept in the cache folder; `--demo-reset` starts it over. |

The desktop app: `AMETONE_PYTHON` runs its server with another Python (from a checkout); its own files are in
`~/.config/ametone-desktop` ([Desktop App](desktop.md)).
