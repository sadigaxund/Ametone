"""The three sources: MusicBrainz (the song, its album, genres, label, composer, key), Cover Art Archive (the picture) and
Wikidata (composer, genre, year, key, composed, instrument). None needs a key. Each gives answers as
{detail: value}; a detail with several values gives a list."""
import re

from .text import norm, plain, same_title, shared, split_title, title_case
from .web import Source

MB = Source("MusicBrainz", "https://musicbrainz.org/ws/2/", 1.1, "AMETONE_DETAILS_MB")
CAA = Source("Cover Art Archive", "https://coverartarchive.org/", 0.3, "AMETONE_DETAILS_CAA", ("coverartarchive.org", "archive.org"))
WD = Source("Wikidata", "https://www.wikidata.org/w/api.php", 0.3, "AMETONE_DETAILS_WD")
ALL = (MB, CAA, WD)

FIELDS = ("Cover", "Title", "Subtitle", "Artist", "Album", "Year", "Genre")
TAGS = ("Composer", "Label", "Key Signature", "Composed", "Instrument")
LISTS = ("Artist", "Album", "Genre", "Composer", "Label", "Instrument")
GENRES_MAX = 3
_UUID = re.compile(r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")


def uuid_ok(s) -> bool:
    return isinstance(s, str) and bool(_UUID.match(s))


def _quote(s: str) -> str:
    return '"' + re.sub(r'(["\\])', r"\\\1", s) + '"'


def _credit(credit) -> list:
    return [plain(a["name"]) for a in credit or [] if isinstance(a, dict) and a.get("name")]


def _known_as(credit) -> list:
    """Every name the artists go by ("Beethoven" for Ludwig van Beethoven)."""
    out = _credit(credit)
    for a in credit or []:
        who = (a.get("artist") or {}) if isinstance(a, dict) else {}
        out += [who.get("name"), who.get("sort-name"), *(x.get("name") for x in who.get("aliases") or [])]
    return list(dict.fromkeys(n for n in out if n))


def _year(date) -> str:
    m = re.match(r"^\+?(\d{4})", str(date or ""))
    return m.group(1) if m else ""


# ---- MusicBrainz ----

def mb_search(song: dict, memo: dict) -> list:
    """Candidates for a song: by its own details, or by the words typed (`q`)."""
    if song.get("q"):
        tries = [{"dismax": "true", "query": song["q"]}]
    else:
        title, sub, artists = song["title"], song.get("subtitle") or "", song.get("artists") or []
        who = " AND (" + " OR ".join(f"artist:{_quote(a)}" for a in artists[:4]) + ")" if artists else ""
        names = [title + " " + sub, title] if sub else [title]  # with the subtitle first, in one question
        tries = [{"query": f"{'recording:' + _quote(names[0]) if not sub else '(' + ' OR '.join('recording:' + _quote(n) for n in names) + ')'}{who}"}]
        tries.append({"dismax": "true", "query": " ".join([title, *artists[:1]])})
    for t in tries:
        got = MB.get("recording", {"fmt": "json", "limit": "100", **t}, memo=memo)
        rows = [_candidate(r) for r in (got or {}).get("recordings") or []]
        rows = [r for r in rows if r["score"] >= 60]
        if not song.get("q"):  # neither the title nor the artist: another song that shares a word
            rows = [r for r in rows if same_title(r["title"], song["title"]) or known(song.get("artists") or [], r)]
        if rows:
            return rows
    return []


def known(artists: list, c: dict) -> bool:
    """Is one of these artists on the found song, by any of the names they go by?"""
    names = {norm(n) for n in (*c["artists"], *c.get("aka", ()))}
    return any(norm(a) in names for a in artists)


def _album_rank(rel: dict) -> tuple:
    """The album a song is from: official, a plain album before a single, a collection last, the earliest first."""
    g = rel.get("release-group") or {}
    kind = {"Album": 0, "EP": 1, "Single": 2}.get(g.get("primary-type"), 3) + (4 if g.get("secondary-types") else 0)
    return (rel.get("status") not in ("Official", None), kind, rel.get("date") or "9999")


def _candidate(r: dict) -> dict:
    rels = sorted(r.get("releases") or [], key=_album_rank)
    best = rels[0] if rels else {}
    return {"id": r["id"], "title": plain(r.get("title") or ""), "note": r.get("disambiguation") or "",
            "artists": _credit(r.get("artist-credit")), "aka": _known_as(r.get("artist-credit")), "album": plain(best.get("title") or ""),
            "kind": sum(_album_rank(best)[:2]) if best else 9, "editions": len(rels),
            "year": _year(r.get("first-release-date")), "length": round((r.get("length") or 0) / 1000), "score": int(r.get("score") or 0)}


def _genres(song_and_album: list, artists: list) -> list:
    """The most used genres of the song, else its album; of the artist only the first."""
    for h, most in [(h, GENRES_MAX) for h in song_and_album] + [(a, 1) for a in artists]:
        gs = sorted((h or {}).get("genres") or [], key=lambda g: -int(g.get("count") or 0))
        if gs:
            return [title_case(g["name"]) for g in gs[:most]]
    return []


_NOTE_SKIP = re.compile(r"\b(mix of|part of|album|explicit|clean|censored|master\w*|mono|stereo|original|single|version from|from|on|atmos)\b", re.I)


def _note(s: str) -> str:
    """What tells this recording from others, when it reads as a subtitle (live, acoustic, a version's name)."""
    return "" if len(s) > 30 or _NOTE_SKIP.search(s) else title_case(plain(s))


def mb_details(rid: str, song: dict, memo: dict, early=lambda found: None) -> dict:
    """Everything MusicBrainz knows about one recording: {"answers": [..], "release", "group", "work"}. `early`: the same
    before the album was asked for (no label, perhaps no genre yet)."""
    r = MB.get(f"recording/{rid}", {"fmt": "json", "inc": "artist-credits releases release-groups genres work-rels work-level-rels artist-rels"}, memo=memo)
    if not r:
        return {"answers": []}
    rels = sorted(r.get("releases") or [], key=_album_rank)
    best = rels[0] if rels else {}
    group = best.get("release-group") or {}
    title, sub = split_title(plain(r.get("title") or ""), song.get("title") or "")
    credit = [a.get("artist") or {} for a in r.get("artist-credit") or [] if isinstance(a, dict)]
    main = {"Title": title, "Subtitle": sub or _note(r.get("disambiguation") or ""), "Artist": _credit(r.get("artist-credit")),
            "Album": [plain(best["title"])] if best.get("title") else [], "Year": _year(r.get("first-release-date"))}
    work = next((x["work"] for x in r.get("relations") or [] if x.get("type") == "performance" and x.get("work")), {})
    main["Composer"] = list(dict.fromkeys(plain(x["artist"]["name"]) for x in work.get("relations") or []
                                          if x.get("type") in ("composer", "writer") and x.get("artist")))
    main["Key Signature"] = next((a["value"] for a in work.get("attributes") or [] if a.get("type") == "Key"), "")
    more = [{"Album": [plain(x["title"])], "Year": _year(x.get("date"))} for x in rels[1:] if x.get("title") != best.get("title")]
    seen, others = set(), []
    for o in more:
        if o["Album"][0] not in seen and len(others) < 4:
            seen.add(o["Album"][0])
            others.append(o)
    out = {"release": best.get("id"), "group": group.get("id"), "work": work.get("id"), "artists": main["Artist"], "composers": main["Composer"]}
    early({**out, "answers": [{**main, "Genre": _genres([r], [])}, *others]})
    rel = MB.get(f"release/{best['id']}", {"fmt": "json", "inc": "labels release-groups genres artist-credits"}, memo=memo) if best else None
    main["Genre"] = _genres([r, (rel or {}).get("release-group"), rel], credit)
    label = [plain(x["label"]["name"]) for x in (rel or {}).get("label-info") or [] if (x.get("label") or {}).get("name")]
    main["Label"] = [v for v in dict.fromkeys(label) if v != "[no label]"][:1]
    return {**out, "answers": [main, *others]}


# ---- Cover Art Archive ----

def caa_cover(release: str, group: str) -> bytes | None:
    """The front picture, up to 1200 px: the album's own, else this edition's."""
    for path in ([f"release-group/{group}/front-1200"] if uuid_ok(group) else []) + ([f"release/{release}/front-1200"] if uuid_ok(release) else []):
        raw = CAA.get(path, raw=True)
        if raw:
            return raw
    return None


# ---- Wikidata ----

_WD_LINKS = {"P86": "Composer", "P136": "Genre", "P826": "Key Signature", "P870": "Instrument", "P264": "Label"}


def _wd(params: dict, memo: dict) -> dict:
    return WD.get("", {"format": "json", **params}, memo=memo) or {}


def _wd_find(q: str, memo: dict) -> list:
    got = _wd({"action": "query", "list": "search", "srlimit": "5", "srsearch": q}, memo)
    return [x["title"] for x in (got.get("query") or {}).get("search") or [] if re.match(r"^Q\d+$", x.get("title") or "")]


def _wd_items(ids: list, props: str, memo: dict) -> dict:
    if not ids:
        return {}
    return _wd({"action": "wbgetentities", "props": props, "languages": "en|mul", "ids": "|".join(ids[:50])}, memo).get("entities") or {}


def _values(entity: dict, prop: str) -> list:
    rows = [c for c in (entity.get("claims") or {}).get(prop) or [] if c.get("rank") != "deprecated"]
    return [v for v in ((c.get("mainsnak") or {}).get("datavalue", {}).get("value") for c in rows) if v is not None]


def _label(entity: dict) -> str:
    labels = entity.get("labels") or {}
    return next((labels[k]["value"] for k in ("en", "mul") if labels.get(k)), "")


def _names(entity: dict) -> list:
    return [_label(entity), *(a["value"] for v in (entity.get("aliases") or {}).values() for a in v)]


def wd_details(song: dict, found: dict, memo: dict) -> dict:
    """What Wikidata says about the work or the album's single MusicBrainz found; without one, by title and names."""
    ids = []
    if uuid_ok(found.get("work")):
        ids = _wd_find(f"haswbstatement:P435={found['work']}", memo)
    people = [*(song.get("artists") or []), *(found.get("artists") or []), *(found.get("composers") or [])]
    title = song.get("title") or ""
    by_name = not ids
    if by_name and title and people:
        ids = _wd_find(f"{_quote(title)} {people[0]} haswbstatement:P86", memo) or _wd_find(f"{_quote(title)} {people[0]} haswbstatement:P175", memo)
    items = _wd_items(ids, "claims|labels|aliases", memo)
    links = {v["id"] for e in items.values() for p in (*_WD_LINKS, "P175") for v in _values(e, p) if isinstance(v, dict) and v.get("id")}
    names = {q: _label(e) for q, e in _wd_items(sorted(links), "labels", memo).items()} if links else {}
    for q in ids:
        e = items.get(q) or {}
        linked = {p: [names[v["id"]] for v in _values(e, p) if isinstance(v, dict) and names.get(v.get("id"))] for p in (*_WD_LINKS, "P175")}
        if by_name and not (any(norm(n) and same_title(n, title) for n in _names(e)) and shared(people, linked["P86"] + linked["P175"])):
            continue
        out = {}
        for p, field in _WD_LINKS.items():
            vals = [title_case(v) if field in ("Genre", "Instrument", "Key Signature") else v for v in dict.fromkeys(linked[p])]
            if vals:
                out[field] = vals[:GENRES_MAX] if field in LISTS else vals[0]
        for p, field in (("P577", "Year"), ("P571", "Composed")):
            years = sorted(y for y in (_year((v or {}).get("time")) for v in _values(e, p) if isinstance(v, dict)) if y)
            if years:
                out[field] = years[0]
        return out
    return {}
