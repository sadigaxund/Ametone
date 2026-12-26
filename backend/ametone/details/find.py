"""One song looked up: MusicBrainz first, then the picture and Wikidata side by side, their answers put together per
detail with the sources that gave them, and how well the found song fits."""
import base64
import hashlib
import os
import threading
import time
from io import BytesIO

from . import sources
from .sources import CAA, FIELDS, LISTS, MB, TAGS, WD, known
from .text import norm, same_title

LENGTH_S = 7        # a match this much longer or shorter still fits
ANSWERS_MAX = 6
KEEP_S = 2 * 86400  # pictures nobody waits for go after this
_dir = ""


def init(cache_root: str) -> None:
    global _dir
    _dir = os.path.join(cache_root, "details")
    os.makedirs(_dir, exist_ok=True)


# ---- pictures ----

def cover_file(cid: str) -> str:
    return os.path.join(_dir, cid + ".jpg")


def cover_bytes(cid) -> bytes | None:
    if not isinstance(cid, str) or not cid.isalnum() or len(cid) != 32:
        return None
    try:
        with open(cover_file(cid), "rb") as fh:
            return fh.read()
    except OSError:
        return None


def _look(raw: bytes) -> tuple:
    """(picture, width, height, 64 bits of what it shows)"""
    from PIL import Image
    img = Image.open(BytesIO(raw)).convert("RGB")
    grey = list(img.convert("L").resize((8, 8), Image.LANCZOS).tobytes())
    mean = sum(grey) / 64
    return img, img.width, img.height, sum(1 << i for i, v in enumerate(grey) if v > mean)


def _keep_cover(raw: bytes, mine: bytes | None) -> dict | None:
    """The picture kept until it is used, with a small copy for the list. `same`: the track has this picture already, as
    large or larger."""
    from ..own_tmp import own_tmp
    try:
        img, w, h, bits = _look(raw)
        cid = hashlib.sha256(raw).hexdigest()[:32]
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=92)
        tmp = own_tmp(cover_file(cid))
        with open(tmp, "wb") as fh:
            fh.write(buf.getvalue())
        os.replace(tmp, cover_file(cid))
        img.thumbnail((112, 112))
        small = BytesIO()
        img.save(small, format="JPEG", quality=80)
    except Exception:
        return None
    out = {"v": cid, "w": w, "h": h, "thumb": "data:image/jpeg;base64," + base64.b64encode(small.getvalue()).decode()}
    try:
        _, mw, mh, mbits = _look(mine) if mine else (None, 0, 0, 0)
        out["same"] = bool(mine) and (bits ^ mbits).bit_count() <= 6 and mw >= w and mh >= h
    except Exception:
        out["same"] = False
    return out


def sweep(wanted: set) -> None:
    """Pictures of searches long over go."""
    for name in os.listdir(_dir) if os.path.isdir(_dir) else []:
        p = os.path.join(_dir, name)
        try:
            if name[:32] not in wanted and time.time() - os.path.getmtime(p) > KEEP_S:
                os.remove(p)
        except OSError:
            pass


# ---- how well it fits ----

def _off(song: dict, c: dict):
    """How many seconds the match is longer (None: one of the lengths is not known)."""
    return round(c["length"] - song["length"]) if song.get("length") and c.get("length") else None


def why_not(song: dict, c: dict) -> str:
    """What differs, in words for the row; "" when title, artist and length fit."""
    if not same_title(c["title"], song["title"]):
        return "The match has another title"
    if not song.get("artists"):
        return "This song has no artist to compare"
    if not known(song["artists"], c):
        return "The match has another artist"
    off = _off(song, c)
    if off is None:
        return "The length could not be compared"
    if abs(off) > LENGTH_S:
        n = f"{abs(off)} seconds" if abs(off) < 90 else f"{round(abs(off) / 60)} minutes"
        return f"The match is {n} {'longer' if off > 0 else 'shorter'}"
    return ""


def rank(song: dict, rows: list) -> list:
    """The candidates, the best fit first."""
    whole = norm(f"{song['title']} {song.get('subtitle') or ''}")

    def key(c: dict):
        off = _off(song, c)
        return (not same_title(c["title"], song["title"]) if song["title"] else False,
                not known(song["artists"], c) if song.get("artists") else False,
                off is None or abs(off) > LENGTH_S,
                norm(c["title"]) != whole and norm(f"{c['title']} {c['note']}") != whole,
                bool(c["note"]) and norm(c["note"]) not in whole, c["score"] < 90, c["kind"], -c["editions"], -c["score"], c["year"] or "9999")
    return sorted(rows, key=key)


# ---- together ----

def _put(out: dict, source: str, answers: dict) -> None:
    """Add one source's answers; one that says the same as an earlier one joins it."""
    for field in (*FIELDS, *TAGS):
        v = answers.get(field)
        if not v or field == "Cover":
            continue
        v = list(dict.fromkeys(v)) if isinstance(v, list) else str(v)
        rows = out.setdefault(field, [])
        as_text = " ".join(sorted(norm(x) for x in v)) if isinstance(v, list) else norm(v)
        twin = next((r for r in rows if r["_"] == as_text), None)
        if twin:
            if source not in twin["s"]:
                twin["s"].append(source)
        elif len(rows) < ANSWERS_MAX:
            rows.append({"v": v, "s": [source], "_": as_text})


def look_up(song: dict, done, step=lambda n: None, now: bool = False, gone=lambda: False, so_far=lambda result: None) -> None:
    """Ask every source about `song` {title, subtitle, artists, length, q, match, cover}; `done(result)` when all have
    answered or given up. `step(n)`: how many are through. `so_far(result)`: what is known at each step, for a window that
    shows it. `gone()`: nobody wants it any more."""
    memo: dict = {}
    got = {"rows": [], "best": None, "mb": {}, "wd": {}, "cover": None}
    failed: list = []
    left = {"n": 3, "asked": False}
    lock = threading.Lock()

    def tell(**more) -> None:
        with lock:
            got.update(more)
            if now and left["n"]:
                so_far(_result(song, got, failed))

    def through(name: str, error) -> None:
        with lock:
            left["n"] -= 1
            if error is not None:
                failed.append(name)
            n = left["n"]
            if n and now:
                so_far(_result(song, got, failed))
        step(3 - n)
        if n == 0:
            done(None if gone() else _result(song, got, failed))

    def others(mb: dict) -> None:
        """The picture and Wikidata, as soon as MusicBrainz has named the song; once per song."""
        if left["asked"]:
            return
        left["asked"] = True
        if mb.get("release") or mb.get("group"):
            CAA.put(lambda: None if gone() else sources.caa_cover(mb.get("release"), mb.get("group")), have_cover, now)
        else:
            through(CAA.name, None)
        who = song if song["title"] or not got["best"] else {**song, "title": got["best"]["title"], "artists": got["best"]["artists"]}
        WD.put(lambda: {} if gone() else sources.wd_details(who, mb, memo_wd), have_wd, now)

    def early(mb: dict) -> None:
        tell(mb=mb)
        others(mb)

    def ask_mb():
        if gone():
            return None
        rows = [song["match"]] if song.get("match") else rank(song, sources.mb_search(song, memo))
        if not rows:
            return {}
        if not got["best"]:
            c = rows[0]
            tell(rows=rows, best=c, mb={"answers": [{"Title": c["title"], "Artist": c["artists"], "Album": [c["album"]] if c["album"] else [], "Year": c["year"]}]})
        return {"rows": rows, "best": rows[0], "mb": sources.mb_details(rows[0]["id"], song, memo, early)}

    def have_mb(answer, error):
        with lock:
            got.update(answer or {})
        through(MB.name, error)
        others(got["mb"])

    def have_cover(raw, error):
        if raw:
            pic = _keep_cover(raw, song.get("cover"))
            with lock:
                got["cover"] = pic
        through(CAA.name, error)

    def have_wd(answer, error):
        with lock:
            got["wd"] = answer or {}
        through(WD.name, error)

    memo_wd: dict = {}
    MB.put(ask_mb, have_mb, now)


def _row(c: dict | None) -> dict | None:
    """A found song as the page shows it."""
    return {k: c.get(k) for k in ("id", "title", "note", "artists", "album", "year", "length", "score")} if c else None


def _result(song: dict, got: dict, failed: list) -> dict:
    answers: dict = {}
    mb = got["mb"].get("answers") or []
    if mb:
        _put(answers, MB.name, mb[0])
    _put(answers, WD.name, got["wd"])
    for other in mb[1:]:
        _put(answers, MB.name, other)
    for rows in answers.values():
        for r in rows:
            r.pop("_")
    if got["cover"]:
        answers["Cover"] = [{**got["cover"], "s": [CAA.name]}]
    answers = {f: answers[f] for f in (*FIELDS, *TAGS) if f in answers}  # in the same order at every step
    best = got["best"]
    if best:
        why = why_not(song, best)
    elif answers:
        why = "The length could not be compared"
    else:
        why = "No source answered" if len(failed) >= 2 or MB.name in failed else "Not in any source"
    return {"state": ("check" if why else "good") if answers else "none", "why": why, "match": _row(best),
            "matches": [_row(c) for c in got["rows"][:12]], "answers": answers, "failed": failed, "lists": list(LISTS)}
