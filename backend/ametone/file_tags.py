"""What a library file says about itself (spec LIB-60, LIB-61): its details, read the same way from every format, and
the hidden tag that names its track.

`details` gives the raw values: what Ametone wrote last is kept in the track's record in this very form (`wrote`), so a
later look at the file compares like with like and finds only what another program changed. The id is
"<library id>/<track id>" in a tag no player shows; one of another library means nothing here.
"""
import hashlib
import os
from typing import Optional

ID = "AMETONE_ID"
# Values this program writes by itself beside the details (render.py), or that are details already.
_VORBIS = {"title", "subtitle", "artist", "artists", "display artist", "album", "albums", "albumartist", "genre", "date",
           "year", "composer", "tracknumber", "discnumber", "comment", "source_url", "metadata_block_picture", "ametone_id"}
_TXXX = {"artists", "display artist", "albums", "source_url", "ametone_id"}


def _clean(values) -> list:
    return [s for s in (str(v).strip() for v in values or []) if s]


def details(path: str) -> dict:
    """The file's details: lists of text per field, its custom tags by lower-case name, the picture's print, the id and
    the length. Raises when the file cannot be read as audio."""
    from mutagen import File
    raw = File(path)
    if raw is None:
        raise ValueError("not readable as audio")
    out = {"title": [], "subtitle": [], "artist": [], "artists": [], "album": [], "albums": [], "genre": [], "year": [],
           "composer": [], "album artist": [], "track": [], "disc": [], "custom": {}, "cover": "", "id": ""}
    tags, pics = raw.tags, []
    if tags is not None and hasattr(tags, "getall"):  # ID3 (mp3, wav, aiff)
        def text(name):
            return _clean(x for f in tags.getall(name) for x in f.text)
        for field, frame in (("title", "TIT2"), ("subtitle", "TIT3"), ("artist", "TPE1"), ("album", "TALB"), ("genre", "TCON"),
                             ("year", "TDRC"), ("album artist", "TPE2"), ("track", "TRCK"), ("disc", "TPOS")):
            out[field] = text(frame)
        out["composer"] = text("TPE3") or text("TCOM")  # Ametone writes TPE3
        for f in tags.getall("TXXX"):
            name = f.desc.strip().lower()
            if name == ID.lower():
                out["id"] = (_clean(f.text) or [""])[0]
            elif name in ("artists", "albums"):
                out[name] = _clean(f.text)
            elif name not in _TXXX:
                out["custom"][name] = _clean(f.text)
        pics = [f.data for f in tags.getall("APIC")]
    elif tags is not None and hasattr(raw, "tags") and type(raw).__name__ in ("MP4",):
        for field, key in (("title", "\xa9nam"), ("artist", "\xa9ART"), ("album", "\xa9alb"), ("genre", "\xa9gen"), ("year", "\xa9day"),
                           ("composer", "\xa9wrt"), ("album artist", "aART")):
            out[field] = _clean(tags.get(key))
        for field, key in (("track", "trkn"), ("disc", "disk")):
            out[field] = _clean(n[0] or "" for n in tags.get(key) or [])
        pics = [bytes(c) for c in tags.get("covr") or []]
        for key, values in tags.items():  # freeform atoms (tags_mp4.py): subtitle, lists, the id, custom tags
            if not key.startswith("----:"):
                continue
            name = key.rsplit(":", 1)[-1].strip().lower()
            vals = _clean(bytes(v).decode("utf-8", "replace") for v in values)
            if name == ID.lower():
                out["id"] = (vals or [""])[0]
            elif name in ("subtitle", "artists", "albums"):
                out[name] = vals
            elif name not in _TXXX:
                out["custom"][name] = vals
    elif tags is not None and hasattr(tags, "keys"):  # Vorbis comments (flac, ogg, opus)
        for key in set(k.lower() for k in tags.keys()):
            values = _clean(tags.get(key))
            field = {"albumartist": "album artist", "tracknumber": "track", "discnumber": "disc", "date": "year"}.get(key, key)
            if key == ID.lower():
                out["id"] = (values or [""])[0]
            elif key == "year":
                out["year"] = out["year"] or values
            elif field in out and field not in ("custom", "cover", "id"):
                out[field] = values
            elif key not in _VORBIS:
                out["custom"][key] = values
        pics = [p.data for p in getattr(raw, "pictures", None) or []] or _clean(tags.get("metadata_block_picture"))
    out["year"] = [y[:4] for y in out["year"]]
    for k in ("track", "disc"):
        out[k] = [v.split("/")[0] for v in out[k]]
    if pics:
        data = pics[0]
        out["cover"] = hashlib.sha1(data if isinstance(data, bytes) else data.encode()).hexdigest()[:16]
    out["length"] = round(float(getattr(raw.info, "length", 0) or 0), 1)
    return out


def write_id(path: str, track: str) -> bool:
    """Put the track's id into the file's hidden tag (the formats Ametone writes, render.TAGGED_EXTS). False: not there."""
    ext = os.path.splitext(path)[1].lstrip(".").lower()
    try:
        if ext in ("m4a", "m4b", "mp4"):
            from mutagen.mp4 import MP4, MP4FreeForm
            f = MP4(path)
            if f.tags is None:
                f.add_tags()
            key = f"----:com.apple.iTunes:{ID}"
            if [bytes(v) for v in f.tags.get(key) or []] != [track.encode()]:
                f.tags[key] = [MP4FreeForm(track.encode())]
                f.save()
            return True
        if ext in ("flac", "ogg", "oga", "opus"):
            from mutagen import File
            f = File(path)
            if f is None:
                return False
            if f.tags is None:
                f.add_tags()
            if f.get(ID) != [track]:
                f[ID] = track
                f.save()
            return True
        if ext in ("mp3", "wav"):
            from mutagen.id3 import TXXX
            if ext == "wav":
                from mutagen.wave import WAVE as Kind
            else:
                from mutagen.mp3 import MP3 as Kind
            f = Kind(path)
            if f.tags is None:
                f.add_tags()
            had = f.tags.getall(f"TXXX:{ID}")
            if not had or had[0].text != [track]:
                f.tags.setall(f"TXXX:{ID}", [TXXX(encoding=3, desc=ID, text=track)])
                f.save()
            return True
    except Exception as e:
        from .config import log
        log.warning("Could not write the track's id into %s: %s", os.path.basename(path), e)
    return False


def as_written(sidecar: dict) -> Optional[dict]:
    """What the file of a track must hold when its record has no `wrote` yet: its details in the raw form. Only for MP3:
    an edit of another format never reached its file then (store._sync_file used the MP3 writer)."""
    if os.path.splitext(sidecar.get("rel_path") or "")[1].lower() != ".mp3":
        return None
    m = sidecar.get("metadata") or {}
    artists, albums = _clean(m.get("artists")), _clean(m.get("albums") or [m.get("album") or ""])
    custom = {str(t.get("key") or "").strip().lower(): _clean([t.get("value") or ""]) for t in m.get("custom_tags") or []}
    pick = lambda *keys: next((custom[k] for k in keys if custom.get(k)), [])  # noqa: E731
    return {"title": _clean([m.get("title") or ""]), "subtitle": _clean([m.get("subtitle") or ""]), "artist": artists,
            "artists": artists if len(artists) > 1 else [], "album": albums[:1], "albums": albums if len(albums) > 1 else [],
            "genre": _clean(m.get("genres")), "year": _clean([m.get("year") or ""])[:1],
            "composer": _clean([m.get("composer") or ""]) or pick("composer"),
            "album artist": pick("album artist", "albumartist") or (artists[:1] if albums else []),
            "track": pick("track", "track number", "tracknumber"), "disc": pick("disc", "disc number", "discnumber"),
            "custom": custom, "guessed": True}


_KEYS = {"album artist": ("album artist", "albumartist"), "track": ("track", "track number", "tracknumber"),
         "disc": ("disc", "disc number", "discnumber")}


def _same(a: list, b: list, sep: str, loose: bool = False) -> bool:
    """Equal values, joined in one text or kept apart. `loose`: also in another order or case (genres are written in
    Title Case, and what an older Ametone wrote is only worked out)."""
    flat = lambda v: [p.strip() for s in v or [] for p in str(s).replace(sep or "|", "|").split("|") if p.strip()]  # noqa: E731
    if loose:
        return sorted(x.casefold() for x in flat(a)) == sorted(x.casefold() for x in flat(b))
    return flat(a) == flat(b)


def changes(now: dict, was: dict, meta: dict) -> dict:
    """The record's details (`meta`) with what another program changed in the file since Ametone wrote it: only the
    details that differ between `now` and `was`. Custom tags: the ones the track has, and album artist, track and disc.
    Empty when nothing did."""
    sep = meta.get("delimiter") or "|"
    differs = lambda k: not _same(now.get(k), was.get(k), sep, k == "genre" or bool(was.get("guessed")))  # noqa: E731
    first = lambda k: (now.get(k) or [""])[0]  # noqa: E731
    out = {}
    if differs("title"):
        out["title"] = first("title")
    if differs("subtitle"):
        out["subtitle"] = first("subtitle") or None
    for many, one in (("artists", "artist"), ("albums", "album")):
        # Programs keep the list in one tag and a text for display in the other: the one that was changed counts.
        if now.get(many) and differs(many):
            out[many] = now[many]
        elif differs(one):
            out[many] = now.get(one) or []
    if "albums" in out:
        out["album"] = out["albums"][0] if out["albums"] else None
    if differs("genre"):
        out["genres"] = now.get("genre") or []
    if differs("year"):
        out["year"] = first("year") or None
    tags = [dict(t) for t in meta.get("custom_tags") or []]
    touched = False

    def put(names: tuple, label: str, value: str) -> None:
        nonlocal tags, touched
        hit = next((t for t in tags if str(t.get("key") or "").strip().lower() in names), None)
        if hit and value:
            hit["value"] = value
        elif hit:
            tags = [t for t in tags if t is not hit]
        elif value:
            tags.append({"key": label, "value": value})
        touched = True
    if differs("composer"):
        out["composer"] = first("composer") or None
        if any(str(t.get("key") or "").strip().lower() == "composer" for t in tags):
            put(("composer",), "Composer", first("composer"))
    for k, names in _KEYS.items():
        if differs(k):
            value = first(k)
            if k == "album artist" and value and value in (out.get("artists") or meta.get("artists") or [])[:1]:
                value = ""  # the first artist is what an empty one means (render._jellyfin_fields)
            put(names, k.title(), value)
    known = {n for names in _KEYS.values() for n in names} | {"composer"}
    for t in list(tags):
        k = str(t.get("key") or "").strip().lower()
        a, b = (now.get("custom") or {}).get(k) or [], (was.get("custom") or {}).get(k) or []
        if k in known or _same(a, b, sep, bool(was.get("guessed"))) or (was.get("guessed") and not a):
            continue
        put((k,), t["key"], sep.join(a))
    if touched:
        out["custom_tags"] = tags
    # What the record says already is no change (our own write seen before it was noted).
    return {k: v for k, v in out.items() if not _as_is(v, meta.get(k), sep, k == "genres")}


def _as_is(new, old, sep: str, loose: bool) -> bool:
    if isinstance(new, list) and new and isinstance(new[0], dict) or isinstance(old, list) and old and isinstance(old[0], dict):
        return new == old
    as_list = lambda v: v if isinstance(v, list) else [] if v in (None, "") else [v]  # noqa: E731
    return _same(as_list(new), as_list(old), sep, loose)
