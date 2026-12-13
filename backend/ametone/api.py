"""The API's compatibility number and feature list (docs/plan.md, client/server compatibility; SRV-34).

`API` is a whole number, raised only by a change that breaks older clients: a route, field or parameter removed or
renamed, a parameter made required, or a changed meaning (the same field now saying something else). Additions never
raise it: they go in `FEATURES` when a client must know whether the server has them, so the client hides what is
missing instead of meeting a 404. `/config` carries both, signed in or not.

Clients (the Android app's built-in page, a desktop relay on another server's library) know the lowest and highest
API they work with. Guard: backend/tests/api_compat_check.py compares the live outline with api_snapshot.json.
"""

API = 1

# What a client may ask about before using it (added after API 1 began; older servers lack the name).
FEATURES = [
    "trash",            # /library/trash and restore (docs/plan.md 24)
    "plugin-updates",   # POST /plugins/update, newer releases in GET /plugins
    "processing",       # library mode "none" with Import for a phone (SRV-33)
    "pairing",          # /auth/pair, /auth/pair/claim
    "import-check",     # POST /library/import/check
    "uploads",          # pieces for large files (/uploads)
    "resolve",          # POST /library/resolve (Unresolved: Add All to Library); `later` on POST /library/import
    "save-later",       # `later` on POST /save: the saved track goes into Unresolved (several plugin results)
    "source-items",     # GET /source-items: a plugin lists the tracks of a link to several (sources[].items in /config)
    "changes",          # POST /changes: what a device did while the server was away, in packages (SRV-40)
    "connect",          # POST /remote/connect: a server's address and sign-in in one go, nothing kept before it worked
    "share-follow",     # Keep Up to Date (`follow`) and picked tracks (kind "tracks") on /shares (SHR-28, SHR-29)
    "guest-app",        # the apps open share links: X-Ametone-Guest / ?g= name the visitor, POST /share/<token>/api/open
]

# The owner servers a relay (remote-library mode) works with.
OWNER_MIN, OWNER_MAX = 1, 1


def owner_compat(owner_api) -> str:
    """For a relay: "ok", "owner-old" (the owner needs an update) or "owner-new" (this relay does). A server from
    before the number counts as API 1."""
    n = owner_api if isinstance(owner_api, int) else 1
    return "owner-old" if n < OWNER_MIN else "owner-new" if n > OWNER_MAX else "ok"
