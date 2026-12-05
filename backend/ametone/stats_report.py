"""
What the Stats tab shows (`GET /stats?range=`), computed from stats.py's running totals and the library index.
Stories are plain rules with thresholds: only the ones that apply are returned, each with the track ids it is about.
"""
import os
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from typing import Callable, Optional

from . import stats

RANGES = {"week": 7, "month": 30, "year": 365, "all": None}
NB = " "  # a number never splits from its word
PARTS = [("Mornings", range(5, 12)), ("Afternoons", range(12, 17)), ("Evenings", range(17, 22)), ("Nights", (22, 23, 0, 1, 2, 3, 4))]


def _n(n: int, word: str, plural: Optional[str] = None) -> str:
    return f"{n}{NB}{word if n == 1 else (plural or word + 's')}"


def _hours(sec: float) -> str:
    h = sec / 3600
    return _n(round(h), "hour") if h >= 1.5 else _n(max(1, round(sec / 60)), "minute")


def _short(name: str, limit: int = 18) -> str:
    return name if len(name) <= limit else name[: limit - 1].rstrip() + "…"


def _days_in(days: dict, n: Optional[int], end: Optional[date] = None) -> dict:
    if n is None:
        return days
    end = end or date.today()
    start = (end - timedelta(days=n - 1)).isoformat()
    return {d: v for d, v in days.items() if start <= d <= end.isoformat()}


def _streaks(days: dict) -> tuple:
    on = sorted(d for d, v in days.items() if v.get("s", 0) >= 60)
    best = run = 0
    prev = None
    for d in on:
        cur = date.fromisoformat(d)
        run = run + 1 if prev and (cur - prev).days == 1 else 1
        best, prev = max(best, run), cur
    today = date.today()
    current = 0
    day = today if today.isoformat() in on else today - timedelta(days=1)
    s = set(on)
    while day.isoformat() in s:
        current += 1
        day -= timedelta(days=1)
    return current, best


def _pct(hist: list, q: float) -> Optional[float]:
    total = sum(hist)
    if not total:
        return None
    acc = 0
    for i, c in enumerate(hist):
        if acc + c >= q * total:
            return round(stats.bucket_ms(i + (q * total - acc) / max(c, 1)))
        acc += c
    return round(stats.bucket_ms(len(hist)))


def build(rng: str, items: list, sizes: Callable[[], dict], has_cover: Callable[[dict], bool]) -> dict:
    snap = stats.snapshot()
    n = RANGES.get(rng, 30)
    days = _days_in(snap["days"], n)
    playable = [it for it in items if not it.get("unresolved") and it.get("track_id")]
    by_tid = {it["track_id"]: it for it in playable}
    per_track = defaultdict(lambda: [0.0, 0])
    for v in days.values():
        for tid, (s, p) in v.get("t", {}).items():
            per_track[tid][0] += s
            per_track[tid][1] += p
    cur, best = _streaks(snap["days"])
    before = None
    if n is not None:
        prev = _days_in(snap["days"], n, date.today() - timedelta(days=n))
        before = (sum(v.get("s", 0) for v in prev.values()), sum(v.get("p", 0) for v in prev.values())) if prev else None
    listening = {
        "prev_seconds": before[0] if before else None, "prev_plays": before[1] if before else None,
        "seconds": sum(v.get("s", 0) for v in days.values()),
        "plays": sum(v.get("p", 0) for v in days.values()),
        "streak": cur, "best_streak": best,
        "tracks": sum(1 for tid, (s, _) in per_track.items() if s >= 30),
    }
    mixes = Counter()
    for v in days.values():
        for m, sec in (v.get("am") or {}).items():
            mixes[m] += sec
    ambience = {"seconds": sum(v.get("a", 0) for v in days.values()),
                "prev_seconds": sum(v.get("a", 0) for v in prev.values()) if n is not None and prev else None,
                "top_mix": mixes.most_common(1)[0][0] if mixes else None}
    cal_start = date.today() - timedelta(days=370)
    calendar = [[d, round(v.get("s", 0) / 60)] for d, v in sorted(snap["days"].items()) if d >= cal_start.isoformat()]
    hours = [[round(s / 60) for s in row] for row in snap["hours"]]
    return {
        "range": rng if rng in RANGES else "month",
        "listening": listening, "ambience": ambience, "calendar": calendar, "hours": hours,
        "top": _top(per_track, by_tid),
        "lists": _lists(snap, playable),
        "library": _library(playable, items, sizes, has_cover),
        "storage": _storage(snap),
        "stories": _stories(snap, playable, by_tid),
    }


def _top(per_track: dict, by_tid: dict) -> dict:
    groups = {"artists": defaultdict(lambda: [0.0, 0]), "albums": defaultdict(lambda: [0.0, 0]), "genres": defaultdict(lambda: [0.0, 0])}
    for tid, (s, p) in per_track.items():
        it = by_tid.get(tid)
        if not it:
            continue
        for field, vals in (("artists", it.get("artists") or []), ("albums", it.get("albums") or [it.get("album")]), ("genres", it.get("genres") or [])):
            for v in {x for x in vals if x}:
                groups[field][v][0] += s
                groups[field][v][1] += p
    tracks = sorted(((tid, s, p) for tid, (s, p) in per_track.items() if tid in by_tid and s > 0), key=lambda x: -x[1])[:5]
    out = {"tracks": [{"id": by_tid[t]["id"], "track_id": t, "name": by_tid[t].get("title") or by_tid[t].get("filename"),
                       "sub": ", ".join(by_tid[t].get("artists") or []), "seconds": s, "plays": p} for t, s, p in tracks]}
    for field, g in groups.items():
        out[field] = [{"name": k, "seconds": s, "plays": p} for k, (s, p) in sorted(g.items(), key=lambda x: -x[1][0])[:5]]
    return out


def _lists(snap: dict, playable: list) -> list:
    tr = snap["tracks"]
    cutoff = (datetime.now() - timedelta(days=90)).isoformat()
    week = _days_in(snap["days"], 7)
    week_plays = Counter()
    for v in week.values():
        for tid, (_, p) in v.get("t", {}).items():
            week_plays[tid] += p
    t = lambda it: tr.get(it["track_id"], {})  # noqa: E731
    rows = [
        ("forgotten", "Forgotten favourites", [it for it in playable if it.get("favorite") and (t(it).get("last") or it.get("last_played") or "") < cutoff]),
        ("never", "Never played", [it for it in playable if not t(it).get("p") and not it.get("play_count")]),
        ("finished", "Always finished", [it for it in playable if t(it).get("f", 0) >= 3 and not t(it).get("k")]),
        ("repeat", "On repeat", [it for it in playable if week_plays[it["track_id"]] >= 5]),
    ]
    return [{"key": k, "label": label, "count": len(xs), "ids": [it["id"] for it in xs]} for k, label, xs in rows]


def _library(playable: list, items: list, sizes: Callable[[], dict], has_cover: Callable[[dict], bool]) -> dict:
    sz = sizes()
    formats = Counter()
    for it in playable:
        formats[os.path.splitext(it.get("rel_path") or "")[1].lstrip(".").upper() or "?"] += sz.get(it["id"], 0)
    today = date.today().replace(day=1)
    months = []
    for i in range(11, -1, -1):
        y, m = today.year, today.month - i
        while m <= 0:
            y, m = y - 1, m + 12
        months.append(f"{y:04d}-{m:02d}")
    added = Counter((it.get("created_at") or "")[:7] for it in playable)
    decades = Counter()
    for it in playable:
        y = str(it.get("year") or "")[:4]
        if y.isdigit():
            decades[f"{y[:3]}0s"] += 1
    genres = Counter(g for it in playable for g in set(it.get("genres") or []))
    missing = [
        ("cover", "No cover", [it for it in playable if not has_cover(it)]),
        ("album", "No album", [it for it in playable if not (it.get("album") or it.get("albums"))]),
        ("year", "No year", [it for it in playable if not it.get("year")]),
        ("genre", "No genre", [it for it in playable if not it.get("genres")]),
        ("unresolved", "Unresolved", [it for it in items if it.get("unresolved")]),
    ]
    return {
        "tracks": len(playable), "seconds": sum(it.get("duration") or 0 for it in playable),
        "bytes": sum(formats.values()), "formats": [{"name": k, "bytes": v} for k, v in formats.most_common()],
        "artists": len({a for it in playable for a in (it.get("artists") or [])}),
        "added": [{"month": m, "count": added.get(m, 0)} for m in months],
        "decades": [{"name": k, "count": v} for k, v in sorted(decades.items(), key=lambda x: -x[1])[:6]],
        "genres": [{"name": k, "count": v} for k, v in genres.most_common(6)],
        "missing": [{"key": k, "label": label, "count": len(xs), "ids": [it["id"] for it in xs]} for k, label, xs in missing],
    }


def _storage(snap: dict) -> dict:
    c = snap["counters"]
    plays = sum(c["sources"].values())
    today = date.today().replace(day=1)
    months = []
    for i in range(11, -1, -1):
        y, m = today.year, today.month - i
        while m <= 0:
            y, m = y - 1, m + 12
        months.append(f"{y:04d}-{m:02d}")
    pv = c["preview"]
    return {
        "sources": c["sources"], "wakeups": c["wakeups"],
        "first_sound": {s: {"median": _pct(h, 0.5), "slow": _pct(h, 0.95), "n": sum(h)} for s, h in c["ttfs"].items()},
        "streamed": [{"month": m, "bytes": c["streamed"].get(m, 0)} for m in months],
        "device_hit_rate": (c["sources"].get("device", 0) / plays) if plays else None,
        "compact_saved": c["compact_saved"],
        "preview_reuse": (pv["reused"] / (pv["reused"] + pv["rendered"])) if (pv["reused"] + pv["rendered"]) else None,
        "preview": {"reused": pv["reused"], "rendered": pv["rendered"]},
    }


def _story(key: str, kind: str, icon: str, hi: str, rest: str, detail: str, ids: list, short_hi: Optional[str] = None) -> dict:
    return {"key": key, "kind": kind, "icon": icon, "hi": hi, "rest": rest, "detail": detail,
            "short_hi": short_hi or hi, "ids": ids}


def _stories(snap: dict, playable: list, by_tid: dict) -> list:
    """Every rule that applies today. Never technical (no storage or speed stories)."""
    out = []
    tr = snap["tracks"]
    today = date.today()
    name = lambda it: it.get("title") or it.get("filename") or "This track"  # noqa: E731
    cutoff = (datetime.now() - timedelta(days=90)).isoformat()
    quiet = [it for it in playable if it.get("favorite") and (tr.get(it["track_id"], {}).get("last") or it.get("last_played") or "") < cutoff]
    if len(quiet) >= 3:
        out.append(_story("quiet", "Rediscover", "heart", _n(len(quiet), "favourite"), "have gone quiet", "Not played in 90 days", [it["id"] for it in quiet]))
    month = {d: v for d, v in snap["days"].items() if d.startswith(today.strftime("%Y-%m"))}
    prev_first = (today.replace(day=1) - timedelta(days=1))
    prev = {d: v for d, v in snap["days"].items() if d.startswith(prev_first.strftime("%Y-%m"))}
    ms, ps = sum(v["s"] for v in month.values()), sum(v["s"] for v in prev.values())
    if ms >= 3600:
        diff = ms - ps
        detail = (f"{_hours(abs(diff))} {'more' if diff > 0 else 'less'} than {prev_first:%B}" if ps >= 3600 and abs(diff) >= 3600 else "And the month is not over")
        ids = [by_tid[t]["id"] for t, _ in Counter({t: x[0] for v in month.values() for t, x in v["t"].items()}).most_common(50) if t in by_tid]
        out.append(_story("month", "This Month", "clock", _hours(ms), f"of music in {today:%B}", detail, ids))
    rep = max(playable, key=lambda it: tr.get(it["track_id"], {}).get("f", 0), default=None)
    if rep and tr.get(rep["track_id"], {}).get("f", 0) >= 5:
        f = tr[rep["track_id"]]["f"]
        mins = round((rep.get("duration") or 0) / 60)
        out.append(_story("repeat", "On Repeat", "repeat", name(rep), "on repeat", f"{_n(f, 'full play')} of all {_n(mins, 'minute')}" if mins else _n(f, "full play"),
                          [rep["id"]], _short(name(rep))))
    since = (today - timedelta(days=60)).isoformat()
    fresh = sorted((it for it in playable if (it.get("created_at") or "") >= since and not tr.get(it["track_id"], {}).get("p") and not it.get("play_count")),
                   key=lambda it: it.get("created_at") or "")
    if len(fresh) >= 3:
        oldest = datetime.fromisoformat(fresh[0]["created_at"].replace(" ", "T")[:19])
        out.append(_story("fresh", "Waiting", "sparkles", _n(len(fresh), "new track"), "still unplayed", f"Some have waited since {oldest:%B}", [it["id"] for it in fresh]))
    artists = Counter()
    for v in month.values():
        for t, (s, _) in v["t"].items():
            for a in set((by_tid.get(t) or {}).get("artists") or []):
                artists[a] += s
    if artists:
        a, s = artists.most_common(1)[0]
        if s >= 3600:
            out.append(_story("artist", "Top Artist", "user", a, "kept you company", f"{_hours(s)}, your most played artist",
                              [it["id"] for it in playable if a in (it.get("artists") or [])], _short(a)))
    cur, best = _streaks(snap["days"])
    if cur >= 3:
        out.append(_story("streak", "Streak", "flame", _n(cur, "day"), "in a row", "Your best ever" if cur >= best else f"Your best is {_n(best, 'day')}", []))
    total = sum(sum(r) for r in snap["hours"])
    if total >= 3 * 3600:
        part, secs = max(((p, sum(snap["hours"][d][h] for d in range(7) for h in hs)) for p, hs in PARTS), key=lambda x: x[1])
        out.append(_story("part", "Your Time", "sun", part, "are for music", f"{round(100 * secs / total)}% of your listening", []))
    done = [it for it in playable if tr.get(it["track_id"], {}).get("f", 0) >= 3 and not tr.get(it["track_id"], {}).get("k")]
    if len(done) >= 3:
        out.append(_story("finished", "Never Skipped", "check", _n(len(done), "track"), "you always finish", "Not skipped once", [it["id"] for it in done]))
    decades = Counter(f"{str(it.get('year'))[:3]}0s" for it in playable if str(it.get("year") or "")[:4].isdigit())
    if decades and len(playable) >= 10:
        d, c = decades.most_common(1)[0]
        if c / len(playable) >= 0.3:
            out.append(_story("decade", "Your Library", "disc", f"The{NB}{d}", "shape your library", f"{round(100 * c / len(playable))}% of your tracks",
                              [it["id"] for it in playable if f"{str(it.get('year'))[:3]}0s" == d]))
    out += _shared_stories(playable, name)
    return out


def _shared_stories(playable: list, name) -> list:
    """Stories about Shared lists: the one people came back to, the guests' favourite track, and one that was still
    being opened after it ended."""
    from . import shares
    try:
        links = shares.list_all()
    except Exception:
        return []
    by_key = {(it.get("track_id") or it.get("youtube_id")): it for it in playable}
    ids = lambda s: [by_key[t]["id"] for t in s.get("track_ids") or [] if t in by_key]  # noqa: E731
    out = []
    top = max(links, key=lambda s: (s["listeners"], s["opens"]), default=None)
    if top and top["listeners"] >= 2:
        out.append(_story("shared_reach", "Shared", "link", top["title"] or "Your Shared list", f"reached {_n(top['listeners'], 'listener')}",
                          f"Opened {_n(top['opens'], 'time')}, {_hours(top['seconds'])} listened" if top["seconds"] >= 3600 else f"Opened {_n(top['opens'], 'time')}",
                          ids(top), _short(top["title"] or "Shared")))
    hearts = Counter()
    where = {}
    for s in links:
        for t, n in (s.get("hearts") or {}).items():
            hearts[t] += n
            where.setdefault(t, s["title"])
    if hearts:
        t, n = hearts.most_common(1)[0]
        if n >= 2 and t in by_key:
            out.append(_story("shared_hearts", "Guests' Favourite", "hearted", name(by_key[t]), f"won {_n(n, 'heart')}",
                              f"From {where[t]}" if where.get(t) else "From your Shared lists", [by_key[t]["id"]], _short(name(by_key[t]))))
    loved = max(links, key=lambda s: s.get("list_hearts", 0), default=None)
    if loved and loved.get("list_hearts", 0) >= 2:
        out.append(_story("shared_loved", "Shared", "hearted", loved["title"] or "Your Shared list", f"was hearted by {_n(loved['list_hearts'], 'listener')}",
                          "Your most loved Shared list", ids(loved), _short(loved["title"] or "Shared")))
    late = max((s for s in links if s["state"] == "ended"), key=lambda s: s.get("late", 0), default=None)
    if late and late.get("late", 0) >= 1:
        out.append(_story("shared_late", "Shared", "link", late["title"] or "A Shared list", "outlived its end",
                          f"Opened {_n(late['late'], 'time')} after it ended", ids(late), _short(late["title"] or "Shared")))
    return out
