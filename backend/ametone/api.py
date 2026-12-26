"""The API's compatibility number and feature list (SRV-34), both in /config. `API` rises only for a change that
breaks older clients; additions go in `FEATURES`. Guard: tests/api_compat_check.py."""

API = 1

# What a client may ask about before using it (added after API 1 began; older servers lack the name).
FEATURES = [
    "trash",            # /library/trash and restore
    "plugin-updates",   # POST /plugins/update, newer releases in GET /plugins
    "processing",       # library mode "none" with Import for a phone (SRV-33)
    "pairing",          # /auth/pair, /auth/pair/claim
    "import-check",     # POST /library/import/check
    "uploads",          # pieces for large files (/uploads)
    "resolve",          # POST /library/resolve (out of Unresolved); `later` on POST /library/import
    "save-later",       # `later` on POST /save: the saved track goes into Unresolved (several plugin results)
    "source-items",     # GET /source-items: a plugin lists the tracks of a link to several (sources[].items in /config)
    "import-queue",     # /import-queue: links imported on the server, resumed after a restart
    "source-kind",      # GET /source-kind: a link names a list or one track, from its address (sources[].lists)
    "changes",          # POST /changes: what a device did while the server was away, in packages (SRV-40)
    "connect",          # POST /remote/connect: a server's address and sign-in in one go, nothing kept before it worked
    "share-follow",     # Keep Up to Date (`follow`) and picked tracks (kind "tracks") on /shares (SHR-28, SHR-29)
    "guest-app",        # the apps open share links: X-Ametone-Guest / ?g= name the visitor, POST /share/<token>/api/open
    "set-aside",        # POST /library/set-aside: a library track into Unresolved
    "play-separately",  # `alone` on /playback/events: a device with its own player, in no device list (PLY-46)
    "control-device",   # `controls` on /playback/events, POST /playback/control and /playback/controlled: the phone as a remote (PLY-59)
    "changes-all",      # kind "request" on POST /changes: pins, playlists, Looks, Shared lists, Trash; `id` on POST /playlists
    "study",            # POST /stats/study: the time studied, per account over all its devices
    "kept-groups",      # GET and PUT /facets/kept: Browse groups that stay without songs
    "details",          # /details: Search Details, one song or several, and GET /library/{id}/history (LIB-75, LIB-76)
    "adjust",           # GET and PUT /pictures/full, GET /pictures/source: the whole picture behind a cut one (LIB-77)
]

# The owner servers a relay (remote-library mode) works with.
OWNER_MIN, OWNER_MAX = 1, 1


def owner_compat(owner_api) -> str:
    """For a relay: "ok", "owner-old" (the owner needs an update) or "owner-new" (this relay does). A server from
    before the number counts as API 1."""
    n = owner_api if isinstance(owner_api, int) else 1
    return "owner-old" if n < OWNER_MIN else "owner-new" if n > OWNER_MAX else "ok"
