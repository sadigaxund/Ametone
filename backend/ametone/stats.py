"""Listening stats as running totals in .ametone/stats/stats.json, held in memory and written back after changes:
per day, weekday-hour and track, the time studied, plus counters. An unreadable file is put aside; stats/copies/ keeps daily copies."""
import json
import logging
import math
import os
import re
import threading
import time
from datetime import datetime, timedelta
from typing import Callable, Optional


log = logging.getLogger("ametone.stats")

SOURCES = ("device", "ssd", "hdd", "compact")
TTFS_BUCKETS = 24          # log-spaced from 10 ms to 10 s
HDD_IDLE_S = 600           # an HDD read after this long without one counts as a wake-up
PLAY_GAP_S = 120           # requests of one track this close together belong to one play
SERVED_TTL_S = 900         # how long "this track was last served from X" is trusted for a listen report

_path: Optional[str] = None
_lock = threading.Lock()
_data: dict = {}
_dirty = False
_served: dict = {}         # track_id -> (source of the play's first request, its time, the last request's time)
_last_hdd = 0.0


def _empty() -> dict:
    return {"version": 1, "days": {}, "hours": [[0.0] * 24 for _ in range(7)], "tracks": {},
            "counters": {"sources": {s: 0 for s in SOURCES}, "wakeups": 0,
                         "ttfs": {s: [0] * TTFS_BUCKETS for s in SOURCES},
                         "streamed": {}, "compact_saved": 0, "preview": {"reused": 0, "rendered": 0}}}


def _valid(d) -> bool:
    return (isinstance(d, dict) and isinstance(d.get("days", {}), dict) and isinstance(d.get("tracks", {}), dict)
            and isinstance(d.get("counters", {}), dict) and isinstance(d.get("hours", []), list))


def _with_defaults(loaded: dict) -> dict:
    base = _empty()
    for k, v in loaded.items():          # additive: keys added later keep their defaults
        if isinstance(v, dict) and isinstance(base.get(k), dict):
            base[k].update(v)
        else:
            base[k] = v
    for s in SOURCES:
        base["counters"]["sources"].setdefault(s, 0)
        base["counters"]["ttfs"].setdefault(s, [0] * TTFS_BUCKETS)
    return base


def _open(path: str, seed: Callable[[], list]) -> tuple:
    """One account's stats and whether they must be written. An unreadable file is put aside (writeback.read_json); then,
    as for a missing one, the newest daily copy goes on, else the plays the tracks remember. `notice` tells the Stats tab."""
    from . import writeback
    there = writeback.exists(path)
    loaded = writeback.read_json(path, _valid)
    changed, notice = False, None
    if loaded is None:
        stem = os.path.basename(path)[:-5]
        day, copy = _newest_backup(path)
        kept = sorted(f for f in _names(os.path.dirname(path)) if f.startswith(stem + ".unreadable-"))
        if there:
            notice = {"at": datetime.now().isoformat(timespec="seconds"), "kept_as": kept[-1] if kept else None, "restored": day}
        loaded, changed = copy or {}, True
        if copy:
            log.warning("Stats go on from the copy of %s.", day)
    d = _with_defaults(loaded)
    if notice:
        d["notice"] = notice
    if not d["tracks"]:
        for it in seed():
            tid = it.get("track_id")
            if tid and (it.get("play_count") or 0) > 0:
                d["tracks"][tid] = {"s": 0.0, "p": int(it["play_count"]), "f": 0, "k": 0, "last": it.get("last_played")}
                changed = True
    return d, changed


def init(library_dir: str, seed: Callable[[], list]) -> None:
    """Load the stats file, or start one seeded from the library's play_count / last_played."""
    global _path, _data
    folder = os.path.join(library_dir, ".ametone", "stats")
    os.makedirs(folder, exist_ok=True)
    _path = os.path.join(folder, "stats.json")
    _others.clear()
    _data, changed = _open(_path, seed)
    if changed:
        _mark()
    threading.Thread(target=_writer, daemon=True, name="stats").start()


# ---- Daily copies: `stats/copies/stats-2026-12-12.json`, the last KEEP_DAYS and the newest of each month before ----
KEEP_DAYS = 7
KEEP_MONTHS = 12
_copied: dict = {}         # path -> the day its copy was last made


def _names(folder: str) -> list:
    try:
        return os.listdir(folder)
    except OSError:
        return []


def _backups(path: str) -> list:
    """[(day, file)] of a stats file's copies, newest first."""
    folder, stem = os.path.join(os.path.dirname(path), "copies"), os.path.basename(path)[:-5]
    rx = re.compile(re.escape(stem) + r"-(\d{4}-\d\d-\d\d)\.json")
    return sorted(((m.group(1), os.path.join(folder, f)) for f in _names(folder) if (m := rx.fullmatch(f))), reverse=True)


def _newest_backup(path: str) -> tuple:
    for day, f in _backups(path):
        try:
            with open(f, encoding="utf-8") as fh:
                d = json.load(fh)
            if _valid(d):
                return day, d
        except (OSError, ValueError):
            continue
    return None, None


def _backup(path: str, text: str, d: dict) -> None:
    """The day's copy, made with the day's first write (the disk is written then anyway)."""
    from . import writeback
    today = datetime.now().strftime("%Y-%m-%d")
    if _copied.get(path) == today or not (d.get("tracks") or d.get("days") or d.get("study")):
        return
    _copied[path] = today
    folder, stem = os.path.join(os.path.dirname(path), "copies"), os.path.basename(path)[:-5]
    had = _backups(path)
    if had and had[0][0] == today:
        return
    writeback.write_text(os.path.join(folder, f"{stem}-{today}.json"), text)
    keep, months = {day for day, _ in had[:KEEP_DAYS - 1]}, set()
    for day, f in had:
        if day[:7] not in months and len(months) < KEEP_MONTHS:
            months.add(day[:7])
        elif day not in keep:
            writeback.remove(f)


_others: dict = {}         # account id -> its stats (accounts.py: everyone but the primary account)
_others_dirty: set = set()


def _mine() -> dict:
    """This request's account's stats (call with _lock held). The primary account's are the old file."""
    from . import accounts
    if accounts.is_primary() or not _path:
        return _data
    who = accounts.uid() or ""
    d = _others.get(who)
    if d is None:
        d, changed = _open(os.path.join(os.path.dirname(_path), f"stats-{who}.json"), accounts.played)
        _others[who] = d
        if changed and (d["tracks"] or d.get("study") or d.get("notice")):
            _others_dirty.add(who)
    return d


def _mark() -> None:
    global _dirty
    from . import accounts
    if accounts.is_primary():
        _dirty = True
    else:
        _others_dirty.add(accounts.uid() or "")


def _writer() -> None:
    while True:
        time.sleep(5)
        flush()


def flush() -> None:
    """Hand what changed to the library writes (every 5 s, and when the server stops, before they go to the disk)."""
    global _dirty
    if not _path:
        return
    from . import writeback  # batched: a play must not wake the library disk
    with _lock:
        todo = [(None, _path, json.dumps(_data, separators=(",", ":")), _data)] if _dirty else []
        todo += [(w, os.path.join(os.path.dirname(_path), f"stats-{w}.json"), json.dumps(_others[w], separators=(",", ":")), _others[w])
                 for w in _others_dirty if w in _others]
        _dirty = False
        _others_dirty.clear()
    for who, path, text, d in todo:
        try:
            writeback.write_text(path, text)
            _backup(path, text, d)
        except OSError as e:
            log.warning("Stats not saved, tried again shortly: %s", e)
            with _lock:
                if who is None:
                    _dirty = True
                else:
                    _others_dirty.add(who)


def snapshot() -> dict:
    """A deep copy for reports."""
    with _lock:
        return json.loads(json.dumps(_mine()))


def notice() -> Optional[dict]:
    """What happened to this account's stats file when it could not be read: {at, kept_as, restored}, for a month."""
    with _lock:
        n = _mine().get("notice")
    since = (datetime.now() - timedelta(days=30)).isoformat()
    return n if isinstance(n, dict) and str(n.get("at") or "") > since else None


def listened() -> dict:
    """Seconds listened per track_id, all time."""
    with _lock:
        return {tid: t.get("s", 0) for tid, t in _mine().get("tracks", {}).items()}


RECENT_DAYS = 30


def per_track() -> dict:
    """Per track_id: seconds listened and skips (all time), plays in the last 30 days (a rolling window, so the first of a
    month is not empty). For the Library's listening fields (sort, filter, dynamic playlists)."""
    since = (datetime.now().date() - timedelta(days=RECENT_DAYS - 1)).isoformat()
    with _lock:
        d = _mine()
        out = {tid: {"s": t.get("s", 0), "k": t.get("k", 0), "r": 0} for tid, t in d.get("tracks", {}).items()}
        for day, d in d.get("days", {}).items():
            if day < since:
                continue
            for tid, (_s, p) in (d.get("t") or {}).items():
                out.setdefault(tid, {"s": 0, "k": 0, "r": 0})["r"] += p
    return out


def _bucket(ms: float) -> int:
    x = (math.log10(max(10.0, min(ms, 10_000.0))) - 1) / 3      # 10 ms .. 10 s -> 0 .. 1
    return min(TTFS_BUCKETS - 1, int(x * TTFS_BUCKETS))


def bucket_ms(i: float) -> float:
    """The time at a (fractional) bucket position, for medians."""
    return 10 ** (1 + 3 * i / TTFS_BUCKETS)


SEEN_MAX = 5000            # listen ids remembered, so a report resent after a lost answer counts once
BACKDATE_DAYS = 60         # a listen queued offline is filed under the day it happened, up to this old


def record_listen(track_id: str, seconds: float, played: bool, finished: bool, skipped: bool,
                  source: str, ttfs_ms: Optional[float], listen_id: Optional[str] = None, at: Optional[str] = None,
                  per_track: bool = True) -> bool:
    """One listen ended. `played`: it counts as a play. `per_track` False (not a track of this library): only the totals
    count it. False for a listen already counted."""
    if not track_id or not _path:
        return False
    seconds = max(0.0, min(float(seconds or 0), 4 * 3600.0))
    now = datetime.now()
    if at:
        try:
            when = datetime.fromisoformat(at.replace("Z", "+00:00")).astimezone().replace(tzinfo=None)
            if now - timedelta(days=BACKDATE_DAYS) <= when <= now:
                now = when
        except ValueError:
            pass
    if source == "server":
        # Where the server says it served this play from; unknown (a restart since, or long ago): counted in neither
        # the sources nor the first-sound times.
        hit = _served.get(track_id)
        source = hit[0] if hit and time.monotonic() - hit[2] < SERVED_TTL_S else "unknown"
    with _lock:
        d = _mine()
        if listen_id:
            seen = d.setdefault("seen", [])
            if listen_id in seen:
                return False
            seen.append(listen_id)
            del seen[:-SEEN_MAX]
        day = d["days"].setdefault(now.strftime("%Y-%m-%d"), {"s": 0.0, "p": 0, "t": {}})
        day["s"] += seconds
        t = day["t"].setdefault(track_id, [0.0, 0]) if per_track else [0.0, 0]
        t[0] += seconds
        d["hours"][now.weekday()][now.hour] += seconds
        tr = d["tracks"].setdefault(track_id, {"s": 0.0, "p": 0, "f": 0, "k": 0, "last": None}) if per_track else dict(s=0.0, p=0, f=0, k=0, last=None)
        tr["s"] += seconds
        tr["f"] += 1 if finished else 0
        tr["k"] += 1 if skipped else 0
        if played:
            day["p"] += 1
            t[1] += 1
            tr["p"] += 1
            tr["last"] = now.isoformat(timespec="seconds")
            if source in SOURCES:
                d["counters"]["sources"][source] += 1
        if ttfs_ms is not None and source in SOURCES and 0 < ttfs_ms < 120_000:
            d["counters"]["ttfs"][source][_bucket(ttfs_ms)] += 1
    _mark()
    return True


def record_ambience(seconds: float, mix: str) -> None:
    """Background Sound was heard for `seconds` (one report per stretch, or every few minutes while it plays).
    Kept per day (`a`) and per mix, as running totals like listens."""
    if not _path:
        return
    seconds = max(0.0, min(float(seconds or 0), 3600.0))
    if seconds <= 0:
        return
    mix = str(mix or "")[:40] or "unknown"
    with _lock:
        d = _mine()
        day = d["days"].setdefault(datetime.now().strftime("%Y-%m-%d"), {"s": 0.0, "p": 0, "t": {}})
        day["a"] = day.get("a", 0.0) + seconds
        mixes = day.setdefault("am", {})
        mixes[mix] = mixes.get(mix, 0.0) + seconds
    _mark()


STUDY_DAYS_MAX = 4000      # days one device may send at once
STUDY_DEVICES_MAX = 100
_DAY = re.compile(r"\d{4}-\d\d-\d\d")


def _study_day(v) -> Optional[dict]:
    """A day of study as a device sent it, or None: seconds, finished rounds, seconds per hour."""
    def num(x, top: float) -> float:
        return max(0.0, min(float(x), top)) if isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) else 0.0
    if not isinstance(v, dict):
        return None
    hours = v.get("h") if isinstance(v.get("h"), dict) else {}
    return {"s": round(num(v.get("s"), 86400), 1), "r": int(num(v.get("r"), 500)),
            "h": {str(int(k)): round(num(x, 3600), 1) for k, x in hours.items() if str(k).isdecimal() and int(k) < 24}}


def record_study(device: str, days: dict) -> dict:
    """The time studied on one device: its own totals per day, so the same day sent twice counts once and a lower number
    never takes any away. Answers with the days of this account's other devices added up."""
    device = re.sub(r"[^\w-]", "", str(device or ""))[:64]
    latest = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")   # a device further east is a day ahead
    changed, others = False, {}
    with _lock:
        d = _mine()
        study = d.setdefault("study", {})
        if device and (device in study or len(study) < STUDY_DEVICES_MAX):
            for day, sent in list((days if isinstance(days, dict) else {}).items())[:STUDY_DAYS_MAX]:
                new = _study_day(sent)
                if not new or not _DAY.fullmatch(str(day)) or day > latest:
                    continue
                mine = study.setdefault(device, {})
                was = mine.get(day) or {"s": 0, "r": 0, "h": {}}
                kept = {"s": max(was["s"], new["s"]), "r": max(was["r"], new["r"]),
                        "h": {h: max(was["h"].get(h, 0), new["h"].get(h, 0)) for h in {*was["h"], *new["h"]}}}
                if kept != was:
                    mine[day], changed = kept, True
        for name, theirs in study.items():
            if name == device:
                continue
            for day, v in theirs.items():
                o = others.setdefault(day, {"s": 0.0, "r": 0, "h": {}})
                o["s"] = round(o["s"] + v["s"], 1)
                o["r"] += v["r"]
                for h, s in v["h"].items():
                    o["h"][h] = round(o["h"].get(h, 0) + s, 1)
    if changed:
        _mark()
    return others


def note_served(track_id: str, source: str, nbytes: int, saved: int = 0) -> None:
    """The audio route served part of a track from `source` (ssd / hdd / compact)."""
    global _last_hdd
    if not _path:
        return
    now_m = time.monotonic()
    hit = _served.get(track_id)
    # One play's first request decides its source: later range requests of the same play may come from a hot copy
    # made meanwhile, and must not relabel a slow start from the HDD as the SSD's.
    if not hit or now_m - hit[2] > PLAY_GAP_S:
        _served[track_id] = (source, now_m, now_m)
    else:
        _served[track_id] = (hit[0], hit[1], now_m)
    month = datetime.now().strftime("%Y-%m")
    with _lock:
        c = _data["counters"]
        c["streamed"][month] = c["streamed"].get(month, 0) + max(0, nbytes)
        c["compact_saved"] += max(0, saved)
        if source == "hdd":
            if time.monotonic() - _last_hdd > HDD_IDLE_S:
                c["wakeups"] += 1
            _last_hdd = time.monotonic()
    _mark()


def note_preview(reused: bool) -> None:
    """An audible preview chunk was asked for: already rendered, or rendered now."""
    if not _path:
        return
    with _lock:
        _data["counters"]["preview"]["reused" if reused else "rendered"] += 1
    _mark()


def range_bytes(range_header: Optional[str], size: int) -> int:
    """Bytes a Range request asks for (the whole file without one)."""
    if not range_header or not range_header.startswith("bytes="):
        return size
    try:
        a, _, b = range_header[6:].split(",")[0].partition("-")
        start = int(a) if a else max(0, size - int(b))
        end = int(b) if (a and b) else size - 1
        return max(0, min(end, size - 1) - start + 1)
    except ValueError:
        return size
