"""Accounts and sign-in (docs/next-round-design.md, "Users, auth, sharing"; step 6).

Off until the first admin account exists: until then every request is let through, as before. From then on every
request needs a signed-in session, except the app's own files and /auth (the gate is in app.py).

- Passwords: scrypt (stdlib), never stored or logged in clear.
- Sessions: a random token; only its SHA-256 is stored. Browsers get it as an HttpOnly cookie; apps (the Android
  app, scripts) send `Authorization: Bearer <token>`. Browser sessions last 90 days from their last use, app
  sessions a year.
- Media key: a second random value per session, accepted only on GET of audio, covers and the playback stream, as
  `?key=`. <audio>, <img> and EventSource cannot send headers, and an app page is on another origin than the server,
  so its cookies would not travel. A leaked media key can play and show, never change anything. Same-origin browser
  pages need none: their cookie travels with <audio> and <img>.
- Roles (docs/plan.md 20): admin (everything, including server settings, plugins and users), editor (changes the
  shared library: import, tag edits, reprocess, batch edit, delete) and listener (plays; own playlists, Favorites,
  pins, stats, Looks and share links). Accounts saved as "member" (before 2026-12-07) are editors. The gate in app.py
  checks every request against `need()`.

Stored next to the library (`<save dir>/.ametone/auth.json`, mode 600) so it survives a wiped cache; a server
without a library keeps it in its cache root.
"""
from __future__ import annotations

import re
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import uuid
from typing import Optional

from . import throttle

BROWSER_DAYS = 90
APP_DAYS = 365
_lock = threading.Lock()
_path: Optional[str] = None
_doc: Optional[dict] = None


class AuthError(ValueError):
    pass


def configure(library_dir: Optional[str], cache_root: str) -> None:
    global _path, _doc
    base = os.path.join(library_dir, ".ametone") if library_dir else cache_root
    _path = os.path.join(base, "auth.json")
    _doc = None


UNREADABLE = "The accounts file cannot be read, so sign-in stays on. Restore it from a backup."
_warned = False


def _load() -> dict:
    """The accounts document. No file yet: an empty one (a new server, sign-in off). A file that exists but cannot be
    read or is damaged must never turn sign-in off: the answer is a locked document (sign-in on, no accounts, nothing
    written over the file), not kept, so the file is read again on the next request."""
    global _doc, _warned
    if _doc is None:
        from . import writeback
        try:
            text = writeback.read_text(_path) if _path else None
            doc = {} if text is None else json.loads(text)
            if not isinstance(doc, dict) or not isinstance(doc.get("users", []), list) or not isinstance(doc.get("sessions", []), list):
                raise ValueError("not an accounts document")
        except (OSError, ValueError, TypeError) as e:
            if not _warned:  # once, not on every request
                _warned = True
                import logging
                logging.getLogger("ametone").error("auth.json: %s. %s", e, UNREADABLE)
            return {"users": [], "sessions": [], "locked": True}
        doc.setdefault("users", [])
        doc.setdefault("sessions", [])
        _doc, _warned = doc, False
    return _doc


def _keep_primary(doc: dict) -> None:
    """Write down once whose the library's first data is (accounts.py): the first admin at that moment. It never moves
    with a role again; worked out from the roles on each request, it made plays, Favorites and stats seem gone when the
    first admin became an editor (2026-12-12)."""
    if not doc.get("primary"):
        admins = sorted((u for u in doc["users"] if u.get("role") == "admin"), key=lambda u: u.get("created") or 0)
        if admins:
            doc["primary"] = admins[0]["id"]


def primary() -> Optional[str]:
    with _lock:
        doc = _load()
        _keep_primary(doc)
        return doc.get("primary")


def _save() -> None:
    if _doc is not None:
        _keep_primary(_doc)
    from . import writeback  # batched with the other library files; mode 600 kept (and in the journal)
    if _doc is None:  # the file could not be read (_load): never write over it
        raise AuthError(UNREADABLE)
    writeback.write_json(_path, _doc, indent=1, mode=0o600)


# scrypt cost: 2^15 (32 MB, about 0.1 s) since 2026-12-09; a password stored with less is stored again at its next
# sign-in (the parameters are kept in each hash, so older ones still check).
SCRYPT_N = 2 ** 15


def _hash_pw(pw: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=SCRYPT_N, r=8, p=1, dklen=32, maxmem=64 * 1024 * 1024)
    return f"scrypt${SCRYPT_N}$8$1${salt.hex()}${h.hex()}"


def _weaker(stored: str) -> bool:
    try:
        return int(stored.split("$")[1]) < SCRYPT_N
    except (IndexError, ValueError):
        return False


def _rehash(uid: str, pw: str) -> None:
    new = _hash_pw(pw)
    with _lock:
        u = next((u for u in _load()["users"] if u["id"] == uid), None)
        if u and _weaker(u["pw"]):
            u["pw"] = new
            _save()


def _check_pw(pw: str, stored: str) -> bool:
    try:
        _, n, r, p, salt, h = stored.split("$")
        got = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=len(h) // 2,
                             maxmem=64 * 1024 * 1024)
        return hmac.compare_digest(got.hex(), h)
    except (ValueError, TypeError):
        return False


# Checked against when the name is unknown, so that answer takes as long as a wrong password.
_DUMMY = _hash_pw(secrets.token_urlsafe(12))


def _sha(v: str) -> str:
    return hashlib.sha256(v.encode()).hexdigest()


def picture_path(uid: str) -> Optional[str]:
    """An account's picture (Settings › Account › Picture); none: the header shows the initial."""
    return os.path.join(os.path.dirname(_path), "pictures", f"{uid}.jpg") if _path else None


def picture_version(uid: str) -> str:
    p = picture_path(uid)
    from . import writeback
    return str(int(writeback.mtime(p))) if p and writeback.exists(p) else ""


def set_picture(uid: str, data: Optional[bytes]) -> None:
    p = picture_path(uid)
    if not p:
        raise AuthError("No place to keep it.")
    from . import writeback  # batched with the other library files (spec SRV-06)
    if data is None:
        writeback.remove(p)
        return
    writeback.write_bytes(p, data)


ROLES = ("admin", "editor", "listener")
_RANK = {"listener": 0, "editor": 1, "admin": 2}


def role_of(u: Optional[dict]) -> str:
    """An account's role; "member" (the old name) is an editor."""
    r = (u or {}).get("role")
    return "editor" if r == "member" else r if r in ROLES else "listener"


def user_by_id(uid: Optional[str]) -> Optional[dict]:
    with _lock:
        return next((u for u in _load()["users"] if u["id"] == uid), None)


def at_least(u: Optional[dict], role: str) -> bool:
    return bool(u) and _RANK[role_of(u)] >= _RANK[role]


def _role(role) -> str:
    role = "editor" if role == "member" else role
    if role not in ROLES:
        raise AuthError("The role is admin, editor or listener.")
    return role


def _public(u: dict) -> dict:
    return {"id": u["id"], "name": u["name"], "role": role_of(u), "created": u.get("created"), "picture": picture_version(u["id"])}


def enabled() -> bool:
    """Sign-in is on: an admin exists (or the file is locked). Never on the desktop app's own server: it answers only
    its window (the launch token), so a library folder that has accounts from a server it was used with before does
    not ask the desktop app to sign in (2026-12-10: it showed a sign-in no one could pass)."""
    if os.environ.get("AMETONE_LAUNCH_TOKEN"):
        return False
    with _lock:
        doc = _load()
        return bool(doc.get("locked")) or any(u["role"] == "admin" for u in doc["users"])


_OFF = ("off", "0", "false", "no")


def open_mode() -> bool:
    """No accounts, on purpose (owner, 2026-12-08): AMETONE_AUTH=off on the server, "Continue without accounts" at the
    first start (auth.json "open"), or the desktop app's own server (its window's launch token). Until an admin exists
    and none of these hold, the server shows only its first-start setup (setup_pending)."""
    if os.environ.get("AMETONE_AUTH", "").strip().lower() in _OFF or os.environ.get("AMETONE_LAUNCH_TOKEN"):
        return True
    with _lock:
        doc = _load()
        return bool(doc.get("open")) and not doc.get("locked")


def setup_pending() -> bool:
    """A fresh server: no admin yet and no choice to run without accounts."""
    return not enabled() and not open_mode()


def choose_open() -> None:
    """The first start's "Continue without accounts": kept in auth.json; creating an admin later turns sign-in on."""
    with _lock:
        doc = _load()
        if doc.get("locked"):
            raise AuthError(UNREADABLE)
        doc["open"] = True
        _save()


USERNAME = re.compile(r"[A-Za-z0-9._-]{3,32}")


def _valid_name(name: str) -> str:
    """A username for a new account: 3-32 letters, digits, . _ - (no spaces); case does not matter at sign-in.
    Accounts made before this rule (names with spaces) keep signing in as they are."""
    name = str(name or "").strip()
    if not USERNAME.fullmatch(name):
        raise AuthError("A username has 3 to 32 letters, digits, dots, dashes or underscores, and no spaces.")
    return name


def _valid_pw(pw: str) -> str:
    if not isinstance(pw, str) or len(pw) < 8:
        raise AuthError("A password has at least 8 characters.")
    return pw


def create_user(name: str, password: str, role: str = "listener", first: bool = False) -> dict:
    """`first`: the first-start setup; refused once any admin exists (two setups sent together make one admin)."""
    name, password = _valid_name(name), _valid_pw(password)
    role = _role(role)
    pw = _hash_pw(password)  # before the lock: a hash takes a moment
    with _lock:
        doc = _load()
        if first and any(u["role"] == "admin" for u in doc["users"]):
            raise AuthError("Sign-in is already set up.")
        if any(u["name"].lower() == name.lower() for u in doc["users"]):
            raise AuthError("That username is taken.")
        if not any(u["role"] == "admin" for u in doc["users"]) and role != "admin":
            raise AuthError("The first account is an admin.")
        u = {"id": uuid.uuid4().hex[:12], "name": name, "role": role, "pw": pw, "created": int(time.time())}
        doc["users"].append(u)
        _save()
        return _public(u)


def users() -> list:
    with _lock:
        return [_public(u) for u in _load()["users"]]


def user(uid: str) -> Optional[dict]:
    with _lock:
        u = next((u for u in _load()["users"] if u["id"] == uid), None)
        return _public(u) if u else None


def update_user(uid: str, *, role: Optional[str] = None, password: Optional[str] = None) -> dict:
    with _lock:
        doc = _load()
        u = next((u for u in doc["users"] if u["id"] == uid), None)
        if not u:
            raise AuthError("No such account.")
        _keep_primary(doc)  # before the role changes
        if role is not None:
            role = _role(role)
            if u["role"] == "admin" and role != "admin" and sum(x["role"] == "admin" for x in doc["users"]) == 1:
                raise AuthError("The last admin stays an admin.")
            u["role"] = role
        if password is not None:
            u["pw"] = _hash_pw(_valid_pw(password))
            doc["sessions"] = [s for s in doc["sessions"] if s["user"] != uid]  # sign out everywhere
            _drop_pairs(uid)  # and a code given out before cannot sign in a new device
        _save()
        return _public(u)


def delete_user(uid: str) -> None:
    with _lock:
        doc = _load()
        u = next((u for u in doc["users"] if u["id"] == uid), None)
        if not u:
            raise AuthError("No such account.")
        if u["role"] == "admin" and sum(x["role"] == "admin" for x in doc["users"]) == 1:
            raise AuthError("The last admin cannot be removed.")
        _keep_primary(doc)
        doc["users"].remove(u)
        doc["sessions"] = [s for s in doc["sessions"] if s["user"] != uid]
        _drop_pairs(uid)
        _save()


def check_password(uid: str, password: str, who: str = "?") -> bool:
    """The account's password (changing it asks for the current one: counted like a sign-in, throttle.py)."""
    mark = throttle.begin(who, f"id:{uid}")
    with _lock:
        u = next((u for u in _load()["users"] if u["id"] == uid), None)
    ok = _check_pw(password, u["pw"] if u else _DUMMY)
    if ok and u:
        throttle.succeeded(who, f"id:{uid}", mark)
    ok = ok and bool(u)
    return ok


def sign_in(name: str, password: str, app: bool = False, label: str = "", who: str = "?", device: str = "") -> dict:
    """A new session: {token, media_key, user, expires}. Wrong username or password: AuthError; too many wrong tries
    from this address or for this account: throttle.TooMany (throttle.py), before the password is even checked."""
    key = str(name or "").strip().lower()
    mark = throttle.begin(who, f"name:{key}")
    with _lock:
        doc = _load()
        if doc.get("locked"):
            raise AuthError(UNREADABLE)
        u = next((u for u in doc["users"] if u["name"].lower() == key), None)
    # Outside the lock (a hash takes a moment), and as long for an unknown name as for a wrong password, so the time
    # taken does not tell which names exist.
    ok = _check_pw(str(password or ""), u["pw"] if u else _DUMMY) and u is not None
    if not ok:
        raise AuthError("Wrong username or password.")
    throttle.succeeded(who, f"name:{key}", mark)
    if _weaker(u["pw"]):
        _rehash(u["id"], str(password or ""))
    return _new_session(u, app, label, device)


def _device_key(device: str) -> str:
    """A device's own id (frontend api/deviceId.ts) as it is kept: a hash, so auth.json holds nobody's hardware id.
    "" for none, or for something that is not one."""
    device = str(device or "")
    return _sha("device:" + device)[:24] if re.fullmatch(r"[A-Za-z0-9._-]{8,80}", device) else ""


def set_device(uid: str, session_id: str, device: str) -> None:
    """A device signed in before it sent an id says which it is; its older sessions end (one entry per device)."""
    key = _device_key(device)
    if not key:
        return
    with _lock:
        doc = _load()
        s = next((s for s in doc["sessions"] if s["id"] == session_id and s["user"] == uid), None)
        if not s or s.get("device") == key:
            return
        s["device"] = key
        doc["sessions"] = [x for x in doc["sessions"] if x is s or x["user"] != uid or x.get("device") != key]
        _save()


def _new_session(u: dict, app: bool, label: str, device: str = "") -> dict:
    """The id of a device never signs anyone in: it only says which older session this one replaces (SET-38)."""
    token, mk = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
    now = int(time.time())
    days = APP_DAYS if app else BROWSER_DAYS
    s = {"id": uuid.uuid4().hex[:12], "h": _sha(token), "mk": _sha(mk), "user": u["id"], "kind": "app" if app else "browser",
         "label": str(label or "")[:80], "created": now, "last": now, "expires": now + days * 86400}
    key = _device_key(device)
    if key:
        s["device"] = key
    with _lock:
        doc = _load()
        doc["sessions"] = [x for x in doc["sessions"] if x["expires"] > now and not (key and x["user"] == u["id"] and x.get("device") == key)]
        doc["sessions"].append(s)
        _save()
    return {"token": token, "media_key": mk, "user": _public(u), "expires": s["expires"], "session": s["id"]}


# The first admin needs a one-time setup code (docs/plan.md 21; owner 2026-12-07): printed in the server's log at the
# start, new at every start, so only someone who can read the server's log (its owner) can claim a fresh server, even
# when the home-network rule is fooled (a container network, a proxy on the same machine). AMETONE_SETUP_CODE sets it.
# The desktop app's local server skips it (its window carries the launch token).
_setup_code: Optional[str] = None


def setup_code() -> str:
    global _setup_code
    if _setup_code is None:
        given = "".join(ch for ch in os.environ.get("AMETONE_SETUP_CODE", "").upper() if ch.isalnum())
        _setup_code = given or "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(8))
    return _setup_code


def setup_code_ok(given: str) -> bool:
    key = "".join(ch for ch in str(given or "").upper() if ch.isalnum())
    return bool(key) and hmac.compare_digest(key, setup_code())


def declare_admin(log) -> None:
    """The admin account from the environment (a container set up by a file, no setup card): AMETONE_ADMIN_USER with
    AMETONE_ADMIN_PASSWORD_FILE (a file holding the password, e.g. a Docker secret) or AMETONE_ADMIN_PASSWORD (the
    password itself, for a plain Compose file; the file wins when both are set). Made only while there are no accounts;
    an existing account is never changed from here."""
    name = os.environ.get("AMETONE_ADMIN_USER", "").strip()
    if not name:
        return
    pf = os.environ.get("AMETONE_ADMIN_PASSWORD_FILE", "").strip()
    plain = os.environ.get("AMETONE_ADMIN_PASSWORD", "")
    if pf:
        try:
            with open(pf, encoding="utf-8") as fh:
                pw = fh.read().rstrip("\r\n")
        except OSError as e:
            log.error("AMETONE_ADMIN_USER is set, but its password file (AMETONE_ADMIN_PASSWORD_FILE) cannot be read: %s", e)
            return
    elif plain:
        pw = plain
    else:
        log.error("AMETONE_ADMIN_USER is set without AMETONE_ADMIN_PASSWORD or AMETONE_ADMIN_PASSWORD_FILE")
        return
    with _lock:
        doc = _load()
        if doc.get("locked") or doc["users"]:
            return
    try:
        create_user(name, pw, "admin", first=True)
        log.warning("Admin account %s made from AMETONE_ADMIN_USER; sign-in is on.", name)
        if not pf:
            log.warning("The admin's password came from AMETONE_ADMIN_PASSWORD: change it in Settings › Account and "
                        "remove it from your Compose file (it is only read at the first start).")
    except AuthError as e:
        log.error("AMETONE_ADMIN_USER: %s", e)


def announce_setup_code(log) -> None:
    """At the start of a server without accounts: the code, where the owner looks (the log). A box of its own, the
    code alone on its line: easy to spot among the other lines, and a triple-click copies it (the field ignores
    spaces, dashes and case)."""
    c = setup_code()
    if setup_pending():
        what = ["Open Ametone in a browser on your home network and create the admin",
                "account with this code (or Continue without accounts, with the same code)."]
    else:
        what = ["Sign-in is off. To create the admin account later",
                "(Settings > Account), use this code."]
    # A side border on every line: some log viewers drop empty lines (owner, 2026-12-09), and these spacers must stay.
    inner = 78
    body = ["AMETONE SETUP CODE", "", f"    {c[:4]}-{c[4:]}", ""] + what + ["It is new at every start (AMETONE_SETUP_CODE fixes it)."]
    rule = "+" + "-" * inner + "+"
    lines = ["", rule] + [f"|  {t}".ljust(inner + 1) + "|" for t in body] + [rule]
    log.warning("\n".join(lines))


# Sign-in by pairing (docs/plan.md 15.8): a signed-in device shows a short code; another device (a phone) types it and
# gets its own session for the same account. Codes live in memory only, are single-use, end after PAIR_SECONDS, and
# every wrong try counts against the code (PAIR_TRIES) and, by its address, against the guesser.
PAIR_SECONDS = 300
PAIR_TRIES = 5
_PAIR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O, 1/I
_pairs: dict = {}


def _drop_pairs(uid: str) -> None:
    for c in [c for c, p in _pairs.items() if p["user"] == uid]:
        _pairs.pop(c, None)


def new_pair_code(uid: str) -> dict:
    """A fresh code for this account (any earlier code of it ends): {code, expires}."""
    now = time.time()
    with _lock:
        for c in [c for c, p in _pairs.items() if p["user"] == uid or p["expires"] <= now]:
            _pairs.pop(c, None)
        code = "".join(secrets.choice(_PAIR_ALPHABET) for _ in range(8))
        _pairs[code] = {"user": uid, "expires": now + PAIR_SECONDS, "tries": 0}
    return {"code": f"{code[:4]}-{code[4:]}", "expires": int(now + PAIR_SECONDS)}


def claim_pair_code(code: str, who: str, label: str = "", device: str = "") -> dict:
    """Trade a code for an app session (as sign_in with app=True). AuthError when wrong, used or expired."""
    key = "".join(ch for ch in str(code or "").upper() if ch.isalnum())
    now = time.time()
    # Wrong codes count per address like wrong passwords; never one count for everyone (anyone could make every
    # device wait), each code has its own few tries and lives 5 minutes.
    mark = throttle.begin(who, f"pair-code:{who}")
    with _lock:
        p = _pairs.get(key)
        ok = bool(p) and p["expires"] > now
        if ok:
            _pairs.pop(key, None)
        else:
            if p:
                p["tries"] += 1
                if p["tries"] >= PAIR_TRIES:
                    _pairs.pop(key, None)
        u = next((u for u in _load()["users"] if p and u["id"] == p["user"]), None) if ok else None
    if not u:
        raise AuthError("That code is wrong or has ended. Get a new one on the signed-in device.")
    throttle.succeeded(who, f"pair-code:{who}", mark)
    return _new_session(u, True, label, device)


def session_user(token: Optional[str] = None, media_key: Optional[str] = None) -> Optional[dict]:
    """The signed-in user for a session token (or a media key), or None. Slides a browser session's end forward."""
    if not token and not media_key:
        return None
    field, val = ("h", _sha(token)) if token else ("mk", _sha(media_key))
    now = int(time.time())
    with _lock:
        doc = _load()
        s = next((s for s in doc["sessions"] if hmac.compare_digest(s.get(field, ""), val)), None)
        if not s or s["expires"] <= now:
            return None
        u = next((u for u in doc["users"] if u["id"] == s["user"]), None)
        if not u:
            return None
        if now - s["last"] > 3600:  # write at most once an hour per session
            s["last"] = now
            if s["kind"] == "browser":
                s["expires"] = now + BROWSER_DAYS * 86400
            _save()
        return {**_public(u), "session": s["id"]}


def sign_out(session_id: str) -> None:
    with _lock:
        doc = _load()
        doc["sessions"] = [s for s in doc["sessions"] if s["id"] != session_id]
        _save()


def sessions(uid: str) -> list:
    with _lock:
        return [{k: s[k] for k in ("id", "kind", "label", "created", "last", "expires")}
                for s in _load()["sessions"] if s["user"] == uid and s["expires"] > time.time()]


def revoke(uid: str, session_id: str) -> None:
    with _lock:
        doc = _load()
        doc["sessions"] = [s for s in doc["sessions"] if not (s["id"] == session_id and s["user"] == uid)]
        _save()
