"""Share links (docs/next-round-design.md, "Share links"; mocks 3-6).

A Shared list is its own list under /share/<token>/ (docs/plan.md phase 5): filled from Favorites, a playlist, a Browse
group or tracks when it is made (`track_ids`), then it has its own title, image and tracks. It follows its source only
with Keep Up to Date on (`follow`, share_source.py).
Links made before that have no `track_ids` and are filled once from their source the first time they are listed
(rules are evaluated here as the Library does in the browser: features/library/rules.ts).

Stored next to the library (`.ametone/shares.json`). Each share keeps its own numbers: opens, distinct listeners
(a random id per browser, never an address), seconds listened, plays and hearts per track. Guest hearts count on
the link, never on the owner's Favorites, once per browser: `hearted` holds, per track, the browsers (the visit
cookie of a browser that opened the page) that hearted it; `hearts` is what was counted before that (2026-12-05) and
stays as a fixed base.
"""
from __future__ import annotations

import os
import re
import secrets
import threading
import time
import unicodedata
from datetime import datetime, timezone
from typing import Optional

from . import writeback

DURATIONS = {"once": None, "15m": 900, "1h": 3600, "24h": 86400, "7d": 7 * 86400, "forever": None}
GRACE = 15 * 60  # an ended link still serves audio this long, so a listener mid-song hears it out
ONCE_VISIT = 12 * 3600  # a "once" link stays open this long for the browser that opened it
_SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{2,39}$")
_lock = threading.Lock()
_path: Optional[str] = None
_img_dir: Optional[str] = None
_doc: Optional[dict] = None


class ShareError(ValueError):
    pass


def configure(library_dir: Optional[str]) -> None:
    global _path, _doc, _img_dir
    _path = os.path.join(library_dir, ".ametone", "shares.json") if library_dir else None
    _img_dir = os.path.join(library_dir, ".ametone", "shares") if library_dir else None
    _doc = None


def _load() -> dict:
    global _doc
    if _doc is None:
        from . import writeback
        _doc = writeback.read_json(_path) or {}
        _doc.setdefault("shares", [])
    return _doc


def _save() -> None:
    if not _path:
        raise ShareError("Share links need a library.")
    from . import writeback
    writeback.write_json(_path, _doc, indent=1, mode=0o600)  # link tokens: owner-readable only


def image_path(token: str) -> Optional[str]:
    """The Shared list's own image (none until one is set)."""
    return os.path.join(_img_dir, f"{token}.jpg") if _img_dir else None


def copy_path(token: str) -> Optional[str]:
    """The copy of its source's picture, taken when the link was made (share_source.py); Reset goes back to it."""
    return os.path.join(_img_dir, f"{token}-copy.jpg") if _img_dir else None


def _pictures(token: str) -> tuple:
    return image_path(token), copy_path(token), bg_image_path(token)


def set_image(token: str, data: Optional[bytes]) -> None:
    path = image_path(token)
    if not path:
        raise ShareError("Share links need a library.")
    from . import writeback  # batched with the other library files (spec SRV-06)
    if data is None:
        writeback.remove(path)
        return
    writeback.write_bytes(path, data)


# Per-link background (docs/plan.md 15.6): what guests see and hear behind the list. Looks match the page's
# (features/backdrop/prefs.ts LOOKS); "image" is the link's own picture. No sound: Background Sound is for long sessions in the app, not for a link kept open in a tab (owner, 2026-12-05).
BG_LOOKS = ("fog", "fireflies", "aurora", "motes", "waves", "bars", "image", "none")
# The rest of a link's Display (owner, 2026-12-05: the dialog's Display section and Copy My Display), checked here so
# a guest page never gets values it cannot draw. Names and ranges are features/backdrop/prefs.ts's and app/rain.ts's.
_BG_CHOICE = {"rain": ("off", "drizzle", "steady"), "accent": ("rain", "image", "cover", "rgb", "custom"),
              "fit": ("fill", "fit"), "readability": ("off", "band", "auto", "both"), "waves": ("eased", "ridgeline", "swell")}
_BG_SWITCH = ("ripples", "ridgeTrue", "ridgeMirror", "barsMirrored")
# Each look's Amount and Reaction ({look: number}); the page keeps them within its own ranges (guest/background.ts).
_BG_PER_LOOK = {"amount": (0, 400), "reaction": (0, 1)}
_MUSIC_LOOKS = ("fog", "fireflies", "aurora", "motes", "waves", "bars")
# zoom from 0.1: the app zooms a picture out below 100% (blurred edges, 2026-12-06); the page keeps its own minimum.
_BG_NUMBER = {"accentHue": (0, 360), "focusX": (0, 100), "focusY": (0, 100), "zoom": (0.1, 3), "blur": (0, 40), "dim": (0, 0.9),
              "bandStart": (0, 1), "bandEase": (0, 1), "bandRound": (0, 1), "bandDark": (0, 1),
              "barsHeight": (0.1, 0.6), "auroraPosition": (0, 1), "auroraSpread": (0, 1)}


def _bg_settings(given: dict) -> dict:
    out = {}
    for k, v in given.items():
        if k in _BG_CHOICE and v in _BG_CHOICE[k]:
            out[k] = v
        elif k in _BG_NUMBER and isinstance(v, (int, float)) and not isinstance(v, bool):
            lo, hi = _BG_NUMBER[k]
            out[k] = min(hi, max(lo, float(v)))
        elif k in _BG_SWITCH and isinstance(v, bool):
            out[k] = v
        elif k in _BG_PER_LOOK and isinstance(v, dict):
            lo, hi = _BG_PER_LOOK[k]
            out[k] = {lk: min(hi, max(lo, float(n))) for lk, n in v.items()
                      if lk in _MUSIC_LOOKS and isinstance(n, (int, float)) and not isinstance(n, bool)}
    return out


def bg_image_path(token: str) -> Optional[str]:
    return os.path.join(_img_dir, f"{token}-bg.jpg") if _img_dir else None


def set_bg_image(token: str, data: Optional[bytes]) -> dict:
    """Store (or with None remove) a link's background picture; returns its details for the guest page."""
    with _lock:
        s = next((s for s in _load()["shares"] if s["token"] == token and _mine(s)), None)
        if not s:
            raise ShareError("No such link.")
        path = bg_image_path(token)
        if not path:
            raise ShareError("Share links need a library.")
        bg = s.setdefault("bg", {})
        from . import writeback
        if data is None:
            writeback.remove(path)
            bg.pop("image", None)
        else:
            import io
            from PIL import Image, ImageOps, ImageStat
            img = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
            img.thumbnail((3840, 3840))
            buf = io.BytesIO()
            img.save(buf, "JPEG", quality=88)
            writeback.write_bytes(path, buf.getvalue())
            small = img.copy()
            small.thumbnail((64, 64))
            bg["image"] = {"v": secrets.token_hex(4), "width": img.width, "height": img.height,
                           "brightness": round(ImageStat.Stat(small.convert("L")).mean[0] / 255, 3)}
        _save()
        return _bg(s)


def _bg(s: dict) -> dict:
    bg = s.get("bg") or {}
    return {"look": bg.get("look") or "fog", "image": bg.get("image"), **(bg.get("settings") or {})}


def _version(path: Optional[str]) -> str:
    from . import writeback
    try:
        return str(int(writeback.mtime(path))) if path and writeback.exists(path) else ""
    except OSError:
        return ""


def _public(s: dict) -> dict:
    st = s.get("stats", {})
    img = image_path(s["token"])
    return {
        "track_ids": list(s.get("track_ids") or []),
        "image_v": _version(img), "copy_v": s.get("copy_v", ""), "follow": bool(s.get("follow")),
        "token": s["token"], "kind": s["kind"], "ref": s["ref"], "title": s.get("title", ""),
        "created": s["created"], "expires": s.get("expires"), "duration": s["duration"], "ended": s.get("ended"),
        "allow_save": s.get("allow_save", False), "show_hearts": s.get("show_hearts", True), "bg": _bg(s),
        "state": state(s), "opens": st.get("opens", 0), "listeners": len(st.get("listeners", [])),
        "seconds": round(st.get("seconds", 0)), "late": st.get("late", 0), "plays": st.get("plays", {}), "hearts": hearts_of(st), "list_hearts": list_hearts(st),
    }


def ends_at(s: dict) -> Optional[int]:
    """When the link stops (unix seconds), or None while it has no end yet (forever; a "once" link not yet opened)."""
    if s.get("ended"):
        return int(s["ended"])
    if s.get("expires"):
        return int(s["expires"])
    if s["duration"] == "once" and s.get("visit_at"):
        return int(s["visit_at"] + ONCE_VISIT)
    return None


def state(s: dict, now: Optional[float] = None) -> str:
    """live, ended (by hand, by time, or a used "once" link past its visit)."""
    now = now or time.time()
    if s.get("ended"):
        return "ended"
    if s.get("expires") and now >= s["expires"]:
        return "ended"
    if s["duration"] == "once" and s.get("visit_at") and now >= s["visit_at"] + ONCE_VISIT:
        return "ended"
    return "live"


_TOKEN_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789"


def new_token() -> str:
    """A link's address: 16 letters and digits (about 82 bits; links made before 2026-12-09 have 8 and keep working)."""
    return "".join(secrets.choice(_TOKEN_CHARS) for _ in range(16))


def create(kind: str, ref: str, title: str, duration: str, slug: str = "", allow_save: bool = False,
           show_hearts: bool = True, track_ids: Optional[list] = None) -> dict:
    # "group": a Browse group (an artist, album, genre or tag value; ref "field\0value"), filled with its tracks now.
    # "tracks": picked one by one.
    if kind not in ("playlist", "favorites", "track", "group", "tracks"):
        raise ShareError("A share is of a playlist, Favorites, a Browse group or a track.")
    if duration not in DURATIONS:
        raise ShareError("Pick how long the link works.")
    slug = (slug or "").strip().lower()
    with _lock:
        doc = _load()
        taken = {s["token"] for s in doc["shares"]}
        if slug:
            if not _SLUG.match(slug):
                raise ShareError("An ending has 3 to 40 letters, digits or dashes.")
            if slug in taken:
                raise ShareError("That ending is already used by another link.")
            token = slug
        else:
            token = new_token()
            while token in taken:
                token = new_token()
        now = int(time.time())
        secs = DURATIONS[duration]
        s = {"token": token, "kind": kind, "ref": ref, "title": str(title or "")[:120], "created": now,
             "duration": duration, "expires": now + secs if secs else None, "allow_save": bool(allow_save),
             "show_hearts": bool(show_hearts), "stats": {}, "track_ids": [str(t) for t in track_ids or []],
             "owner": _owner()}
        doc["shares"].append(s)
        _save()
        return _public(s)


def _owner() -> str:
    from . import accounts
    return accounts.me()


def _mine(s: dict) -> bool:
    from . import accounts
    return accounts.owns(s.get("owner"))


def list_all() -> list:
    """This account's Shared lists (accounts.py), newest first."""
    with _lock:
        return [_public(s) for s in sorted(_load()["shares"], key=lambda x: -x["created"]) if _mine(s)]


def get(token: str) -> Optional[dict]:
    """Any link by its token (guests open links of every account)."""
    with _lock:
        return next((s for s in _load()["shares"] if s["token"] == token), None)


def get_mine(token: str) -> Optional[dict]:
    s = get(token)
    return s if s and _mine(s) else None


def update(token: str, *, extend: Optional[str] = None, end: bool = False, allow_save: Optional[bool] = None,
           show_hearts: Optional[bool] = None, title: Optional[str] = None, add: Optional[list] = None,
           remove: Optional[list] = None, order: Optional[list] = None, bg: Optional[dict] = None,
           slug: Optional[str] = None) -> dict:
    with _lock:
        doc = _load()
        s = next((s for s in doc["shares"] if s["token"] == token and _mine(s)), None)
        if not s:
            raise ShareError("No such link.")
        new = (slug or "").strip().lower()
        if new and new != token:
            # A new address (owner, 2026-12-05, A1): the old one stops at once, so it can take a leaked link back.
            if not _SLUG.match(new):
                raise ShareError("An ending has 3 to 40 letters, digits or dashes.")
            if any(x["token"] == new for x in doc["shares"]):
                raise ShareError("That ending is already used by another link.")
            for old_path, new_path in zip(_pictures(token), _pictures(new)):
                if old_path and new_path and writeback.exists(old_path):
                    writeback.move(old_path, new_path)
            s["token"] = new
        if end:
            s["ended"] = int(time.time())
        if extend:
            if extend not in DURATIONS or extend == "once":
                raise ShareError("Extend by 15 min, 1 hour, 24 hours, 7 days or forever.")
            secs = DURATIONS[extend]
            s["duration"] = extend
            s["expires"] = int(time.time()) + secs if secs else None
            s.pop("ended", None)
        if allow_save is not None:
            s["allow_save"] = bool(allow_save)
        if show_hearts is not None:
            s["show_hearts"] = bool(show_hearts)
        if isinstance(bg, dict):
            cur = s.setdefault("bg", {})
            if "look" in bg:
                if bg["look"] not in BG_LOOKS:
                    raise ShareError("Unknown background.")
                cur["look"] = bg["look"]
            if isinstance(bg.get("settings"), dict):
                cur["settings"] = _bg_settings(bg["settings"])
        if s.get("follow") and (add or remove or order is not None or title is not None):
            raise ShareError("This list keeps up to date by itself. Change where it comes from, or turn Keep Up to Date off.")
        if title is not None:
            if not str(title).strip():
                raise ShareError("A Shared list needs a name.")
            s["title"] = str(title).strip()[:120]
        ids = list(s.get("track_ids") or [])
        if add:
            ids += [str(t) for t in add if str(t) not in ids]
        if remove:
            gone = {str(t) for t in remove}
            ids = [t for t in ids if t not in gone]
        if isinstance(order, list):  # a new order of the same tracks; anything left out keeps its place at the end
            known = set(ids)
            first = [str(t) for t in order if str(t) in known]
            ids = first + [t for t in ids if t not in set(first)]
        if add or remove or order is not None:
            s["track_ids"] = ids
        _save()
        return _public(s)


def delete(token: str) -> None:
    with _lock:
        doc = _load()
        if not any(s["token"] == token and _mine(s) for s in doc["shares"]):
            return
        for s in doc["shares"]:
            if s["token"] == token:
                _fold(doc, s)
        doc["shares"] = [s for s in doc["shares"] if s["token"] != token]
        _save()
    for path in _pictures(token):
        try:
            if path:
                writeback.remove(path)
        except FileNotFoundError:
            pass


def delete_owner(owner: str) -> int:
    """An account was removed (routes/auth.py): every link it made ends at once and goes, with its pictures and its
    numbers (owner, 2026-12-07). Returns how many."""
    if not owner:
        return 0
    with _lock:
        doc = _load()
        gone = [s["token"] for s in doc["shares"] if s.get("owner") == owner]
        if not gone:
            return 0
        doc["shares"] = [s for s in doc["shares"] if s.get("owner") != owner]
        doc.get("totals", {}).pop(owner, None)
        _save()
    for token in gone:
        for path in _pictures(token):
            try:
                if path:
                    writeback.remove(path)
            except FileNotFoundError:
                pass
    return len(gone)


def take_out_track(track_id: str) -> list:
    """A track goes to the Trash (trash.py): out of every link that lists it. Returns [[token, position], ...]."""
    out = []
    with _lock:
        doc = _load()
        for s in doc["shares"]:
            ids = s.get("track_ids")
            if isinstance(ids, list) and track_id in ids:
                out.append([s["token"], ids.index(track_id)])
                s["track_ids"] = [t for t in ids if t != track_id]
        if out:
            _save()
    return out


def put_back_track(track_id: str, places: list) -> None:
    """A track is restored: back into the links it was in, at the same places (links deleted meanwhile are skipped)."""
    if not places:
        return
    with _lock:
        doc = _load()
        by = {s["token"]: s for s in doc["shares"]}
        for token, at in places:
            s = by.get(token)
            if s is None or not isinstance(s.get("track_ids"), list) or track_id in s["track_ids"]:
                continue
            s["track_ids"].insert(min(int(at), len(s["track_ids"])), track_id)
        _save()


def fill(s: dict, ids: list, title: str = "") -> None:
    """Give a link made before Shared lists its own tracks (once, from its source as it is now)."""
    with _lock:
        s["track_ids"] = [str(t) for t in ids]
        if title and not s.get("title"):
            s["title"] = title[:120]
        _save()


def note_copy(s: dict, source: str, version: str) -> None:
    """Which picture was copied (`source`, "" for none) and the copy's own version for its address."""
    with _lock:
        s["copy_of"], s["copy_v"] = source, version
        _save()


def follow(s: dict, on: bool) -> None:
    with _lock:
        s["follow"] = bool(on)
        _save()


def following(kind: str, ref: str) -> list:
    """Every account's links that keep up to date with this source."""
    with _lock:
        return [s for s in _load()["shares"] if s.get("follow") and s["kind"] == kind and s["ref"] == ref]


def take(s: dict, ids: list, title: str) -> None:
    """What the source of a list that keeps up to date holds now (written only when it changed)."""
    title = title[:120] or s.get("title", "")
    with _lock:
        if ids != s.get("track_ids") or title != s.get("title"):
            s["track_ids"], s["title"] = list(ids), title
            _save()


def open_visit(s: dict, visitor: str) -> bool:
    """A guest opens the page. False: a "once" link another browser has already played (claim)."""
    with _lock:
        st = s.setdefault("stats", {})
        if s["duration"] == "once" and s.get("visitor") and s["visitor"] != visitor:
            return False
        st["opens"] = st.get("opens", 0) + 1
        if visitor and visitor not in st.setdefault("listeners", []):
            st["listeners"].append(visitor)
        _save()
        return True


def claim(s: dict, visitor: str) -> bool:
    """A guest plays: a "once" link becomes the first playing browser's, and its time starts (owner, 2026-12-07: the
    first play, not the first open, which is often a chat app fetching a preview of the link). False: someone else's."""
    if s["duration"] != "once":
        return True
    with _lock:
        if s.get("visitor"):
            return s["visitor"] == visitor
        if not visitor:
            return False
        s["visitor"], s["visit_at"] = visitor, int(time.time())
        _save()
        return True


def note_late(s: dict) -> None:
    """Someone opened the link after it ended (the "outlived its end" story)."""
    with _lock:
        st = s.setdefault("stats", {})
        st["late"] = st.get("late", 0) + 1
        _save()


def allowed(s: dict, visitor: str, audio: bool = False) -> bool:
    """May this browser use the link now? Audio gets GRACE after the end, so a song in progress plays out."""
    now = time.time()
    if s["duration"] == "once" and s.get("visitor") and s["visitor"] != visitor:
        return False
    if state(s, now) == "live":
        return True
    if not audio:
        return False
    ended_at = s.get("ended") or s.get("expires") or (s.get("visit_at", 0) + ONCE_VISIT)
    return now - ended_at <= GRACE


LIST = "*"  # the key of a heart on the whole list (owner, 2026-12-05), beside the tracks' keys in `hearted`


def list_hearts(st: dict, visitor: str = "") -> int:
    """Hearts on the list itself; with `visitor`, 1 if that browser gave one."""
    who = st.get("hearted", {}).get(LIST, [])
    return int(visitor in who) if visitor else len(who)


def hearts_of(st: dict, visitor: str = "") -> dict:
    """Hearts per track: the old base plus the browsers that hearted it. With `visitor`: the tracks it hearted."""
    hearted = st.get("hearted", {})
    if visitor:
        return {t: True for t, who in hearted.items() if t != LIST and visitor in who}
    base = st.get("hearts", {})
    return {t: n for t in {*base, *hearted} if t != LIST and (n := base.get(t, 0) + len(hearted.get(t, []))) > 0}


def heart(s: dict, visitor: str, track: str, on: bool) -> dict:
    """One browser's heart on a track: set or cleared, never counted twice. Only browsers that opened the page."""
    with _lock:
        st = s.setdefault("stats", {})
        if visitor in st.get("listeners", []):
            who = st.setdefault("hearted", {}).setdefault(track, [])
            if on and visitor not in who:
                who.append(visitor)
                _save()
            elif not on and visitor in who:
                who.remove(visitor)
                _save()
        return st


# ---- Totals across links (Stats › Shared, owner 2026-12-05: S1 + S2) ----
# Per owner, beside the links: guests' listening per day (the chart), and what deleted links had counted, so the totals
# and the guests' top tracks keep it (only the per-list ranking loses a deleted list). Never shown as its own entry.

def _totals(doc: dict, owner: str) -> dict:
    return doc.setdefault("totals", {}).setdefault(owner or "", {})


def _fold(doc: dict, s: dict) -> None:
    """A link is deleted: its numbers join its owner's running total."""
    st, g = s.get("stats", {}), _totals(doc, s.get("owner", "")).setdefault("gone", {})
    g["opens"] = g.get("opens", 0) + st.get("opens", 0)
    g["seconds"] = g.get("seconds", 0) + st.get("seconds", 0)
    g["listeners"] = sorted(set(g.get("listeners", [])) | set(st.get("listeners", [])))
    g["list_hearts"] = g.get("list_hearts", 0) + list_hearts(st)
    for key, src in (("plays", st.get("plays", {})), ("hearts", hearts_of(st))):
        dst = g.setdefault(key, {})
        for t, n in src.items():
            dst[t] = dst.get(t, 0) + n


def summary() -> dict:
    """This account's links together: totals, the top lists and tracks, and guests' listening per day."""
    from . import accounts
    with _lock:
        doc = _load()
        links = [s for s in doc["shares"] if _mine(s)]
        mine = [t for k, t in doc.get("totals", {}).items() if accounts.owns(k)]
    gone = [t.get("gone", {}) for t in mine]
    plays: dict = {}
    hearts: dict = {}
    for src_plays, src_hearts in [(s.get("stats", {}).get("plays", {}), hearts_of(s.get("stats", {}))) for s in links] + [(g.get("plays", {}), g.get("hearts", {})) for g in gone]:
        for t, n in src_plays.items():
            plays[t] = plays.get(t, 0) + n
        for t, n in src_hearts.items():
            hearts[t] = hearts.get(t, 0) + n
    listeners = set().union(*[set(s.get("stats", {}).get("listeners", [])) for s in links], *[set(g.get("listeners", [])) for g in gone])
    daily: dict = {}
    for t in mine:
        for d, sec in t.get("daily", {}).items():
            daily[d] = daily.get(d, 0) + sec
    ranked = sorted(links, key=lambda s: -s.get("stats", {}).get("seconds", 0))
    return {
        "live": sum(state(s) == "live" for s in links), "total": len(links),
        "opens": sum(s.get("stats", {}).get("opens", 0) for s in links) + sum(g.get("opens", 0) for g in gone),
        "listeners": len(listeners),
        "seconds": round(sum(s.get("stats", {}).get("seconds", 0) for s in links) + sum(g.get("seconds", 0) for g in gone)),
        "plays": sum(plays.values()),
        "list_hearts": sum(list_hearts(s.get("stats", {})) for s in links) + sum(g.get("list_hearts", 0) for g in gone),
        "track_hearts": sum(hearts.values()),
        "top_lists": [_public(s) for s in ranked[:3] if s.get("stats", {}).get("seconds", 0) > 0],
        "top_tracks": [{"key": t, "plays": plays.get(t, 0), "hearts": hearts.get(t, 0)}
                       for t in sorted({*plays, *hearts}, key=lambda t: (-plays.get(t, 0), -hearts.get(t, 0)))[:3]],
        "daily": {d: round(v) for d, v in sorted(daily.items())},
    }


def note(s: dict, *, seconds: float = 0, play: str = "", heart: str = "", heart_on: bool = True) -> dict:
    with _lock:
        st = s.setdefault("stats", {})
        if seconds:
            secs = max(0.0, min(float(seconds), 3600.0))
            st["seconds"] = st.get("seconds", 0) + secs
            day = _totals(_load(), s.get("owner", "")).setdefault("daily", {})
            today = time.strftime("%Y-%m-%d")
            day[today] = day.get(today, 0) + secs
        if play:
            st.setdefault("plays", {})[play] = st.get("plays", {}).get(play, 0) + 1
        if heart:
            h = st.setdefault("hearts", {})
            h[heart] = max(0, h.get(heart, 0) + (1 if heart_on else -1))
        _save()
        return st


# ---- Which tracks a share holds (live) ----

_KIND = {"year": "number", "duration": "duration", "created_at": "date", "updated_at": "date", "favorite": "bool", "play_count": "number",
         "listened": "duration", "last_played": "date", "skips": "number", "recent_plays": "number"}
_UNIT_DAYS = {"d": 1, "w": 7, "m": 30}
_NUMERIC_SORT = {"year", "duration", "play_count", "listened", "skips", "recent_plays"}


def _custom(it: dict, key: str) -> str:
    v = (it.get("custom_fields") or {}).get(key)
    return " ".join(v) if isinstance(v, list) else (v or "")


def _text(it: dict, field: str) -> str:
    """filter.ts fieldText."""
    if field == "title":
        return it.get("title") or ""
    if field == "subtitle":
        return it.get("subtitle") or ""
    if field == "artist":
        return " ".join(it.get("artists") or [])
    if field == "genre":
        return " ".join(it.get("genres") or [])
    if field == "album":
        return " ".join(it.get("albums") or [it.get("album") or ""])
    if field in ("year", "duration"):
        return "" if it.get(field) is None else str(it[field])
    if field in ("created_at", "last_played"):
        return it.get(field) or ""
    if field == "updated_at":
        return it.get("updated_at") or it.get("created_at") or ""
    if field in ("play_count", "listened", "skips", "recent_plays"):
        return str(it.get(field) or 0)
    if field == "favorite":
        return "true" if it.get("favorite") else ""
    if field == "composer":
        return _custom(it, "Composer") or _custom(it, "composer")
    return _custom(it, field)


def _date_ms(v) -> Optional[float]:
    if not v:
        return None
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00").replace(" ", "T"))
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d.timestamp() * 1000
    except ValueError:
        return None


def _match(it: dict, f: dict) -> bool:
    """rules.ts matchRule."""
    op, field, value = f.get("op"), f.get("field", ""), f.get("value", "")
    kind = _KIND.get(field, "text")
    if not op or kind == "text" or op in ("contains", "not"):
        if kind == "bool" and op is None and value in ("yes", "no"):
            return bool(it.get("favorite")) == (value == "yes")
        has = str(value).lower() in _text(it, field).lower()
        return not has if op == "not" else has
    if kind in ("number", "duration"):
        try:
            n = float(it.get(field) if field not in ("play_count", "listened", "skips", "recent_plays") else (it.get(field) or 0))
            want = float(value)
        except (TypeError, ValueError):
            return False
        return n <= want if op == "lte" else n >= want
    if kind == "date":
        at = _date_ms(it.get(field) or (it.get("created_at") if field == "updated_at" else None))
        if op == "never":
            return at is None
        try:
            cutoff = time.time() * 1000 - float(value) * _UNIT_DAYS.get(f.get("unit") or "d", 1) * 86_400_000
        except (TypeError, ValueError):
            return False
        return (at is not None and at >= cutoff) if op == "within" else (at is None or at < cutoff)
    return True


_TEXT_SORT = ("updated_at", "created_at", "title", "subtitle", "artist", "album")


def _number(text: str) -> Optional[float]:
    try:
        return float(text)
    except ValueError:
        return None


def _letters(text: str) -> tuple:
    """Near enough to the browser's localeCompare: accents and capitals decide only between equal words."""
    plain = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)).casefold()
    return plain, text.swapcase()


def _sorted(items: list, field: str, down: bool) -> list:
    """filter.ts applySort."""
    values = [_text(it, field).strip() for it in items]
    filled = [v for v in values if v]
    if field in _NUMERIC_SORT or (field not in _TEXT_SORT and filled and all(_number(v) is not None for v in filled)):
        return sorted(items, key=lambda it: _number(_text(it, field).strip() or "0") or 0, reverse=down)
    out = sorted(items, key=lambda it: _letters(_text(it, field)), reverse=down)
    if field == "subtitle":  # tracks without one go last both ways
        out.sort(key=lambda it: not _text(it, field))
    return out


def tracks(s: dict, items: list, playlist: Optional[dict]) -> list:
    """The share's tracks now, in order. `items`: the library (with listening fields); `playlist`: its source playlist
    (only read for a link without its own `track_ids`)."""
    if "track_ids" in s:
        by_id = {(it.get("track_id") or it.get("youtube_id")): it for it in items}
        return [by_id[t] for t in s["track_ids"] if t in by_id]
    if s["kind"] == "track":
        return [it for it in items if (it.get("track_id") or it.get("youtube_id")) == s["ref"]]
    if s["kind"] == "favorites":
        return [it for it in items if it.get("favorite")]
    if not playlist:
        return []
    filters = playlist.get("filters") or []
    if filters or playlist.get("kind") == "dynamic":  # no rules at all: every track, e.g. the 50 most played
        hits = [it for it in items if all(_match(it, f) for f in filters)]
        sort = playlist.get("sort") or {}
        if sort.get("field"):
            hits = _sorted(hits, sort["field"], sort.get("dir") != "asc")
        return hits[: sort["limit"]] if sort.get("limit") else hits
    by_id = {(it.get("track_id") or it.get("youtube_id")): it for it in items}
    return [by_id[t] for t in playlist.get("track_ids") or [] if t in by_id]
