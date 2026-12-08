"""
Listening stats: running totals, never a per-listen log (docs/offline-and-settings-design.md, Stats).

One JSON document in `<library>/.ametone/stats/stats.json` is the truth; it is small (a year of days plus one entry
per track), so it is held in memory and written back a few seconds after a change. Nothing leaves the server.

- days:     {"YYYY-MM-DD": {"s": seconds, "p": plays, "t": {track_id: [seconds, plays]}}}
- hours:    7 x 24 seconds (Monday first), all time
- tracks:   {track_id: {"s": seconds, "p": plays, "f": finishes, "k": skips, "last": iso}}
- counters: plays by source, HDD wake-ups, time-to-first-sound histograms, bytes streamed per month,
            bytes saved by Compact copies, preview chunks reused / rendered
"""
import json
import math
import os
import threading
import time
from datetime import datetime, timedelta
from typing import Callable, Optional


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


def init(library_dir: str, seed: Callable[[], list]) -> None:
    """Load the stats file, or start one seeded from the library's play_count / last_played."""
    global _path, _data
    folder = os.path.join(os.path.join(library_dir, ".ametone"), "stats")
    os.makedirs(folder, exist_ok=True)
    _path = os.path.join(folder, "stats.json")
    base = _empty()
    try:
        from . import writeback
        text = writeback.read_text(_path)
        if text is None:
            raise FileNotFoundError(_path)
        loaded = json.loads(text)
        for k, v in loaded.items():          # additive: keys added later keep their defaults
            if isinstance(v, dict) and isinstance(base.get(k), dict):
                base[k].update(v)
            else:
                base[k] = v
        for s in SOURCES:
            base["counters"]["sources"].setdefault(s, 0)
            base["counters"]["ttfs"].setdefault(s, [0] * TTFS_BUCKETS)
    except FileNotFoundError:
        for it in seed():
            tid = it.get("track_id")
            if tid and (it.get("play_count") or 0) > 0:
                base["tracks"][tid] = {"s": 0.0, "p": int(it["play_count"]), "f": 0, "k": 0, "last": it.get("last_played")}
        _data = base
        _mark()
    except (OSError, ValueError):
        pass
    _data = base
    threading.Thread(target=_writer, daemon=True, name="stats").start()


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
        d = _empty()
        try:
            from . import writeback
            loaded = json.loads(writeback.read_text(os.path.join(os.path.dirname(_path), f"stats-{who}.json")) or "{}")
            for k, v in loaded.items():
                if isinstance(v, dict) and isinstance(d.get(k), dict):
                    d[k].update(v)
                else:
                    d[k] = v
        except (OSError, ValueError, TypeError):
            pass
        _others[who] = d
    return d


def _mark() -> None:
    global _dirty
    from . import accounts
    if accounts.is_primary():
        _dirty = True
    else:
        _others_dirty.add(accounts.uid() or "")


def _writer() -> None:
    global _dirty
    while True:
        time.sleep(5)
        if not ((_dirty or _others_dirty) and _path):
            continue
        with _lock:
            text = json.dumps(_data, separators=(",", ":")) if _dirty else None
            _dirty = False
            others = {w: json.dumps(_others[w], separators=(",", ":")) for w in _others_dirty if w in _others}
            _others_dirty.clear()
        for w, t in others.items():
            try:
                from . import writeback
                writeback.write_text(os.path.join(os.path.dirname(_path), f"stats-{w}.json"), t)
            except OSError:
                pass
        if text is None:
            continue
        try:
            from . import writeback  # batched: a play must not wake the library disk
            writeback.write_text(_path, text)
        except OSError:
            _mark()


def snapshot() -> dict:
    """A deep copy for reports."""
    with _lock:
        return json.loads(json.dumps(_mine()))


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
    """One listen ended (track finished, changed or the page closed). `played`: it counted as a play.
    `per_track` False (a track this library does not have): only the totals count it, so made-up ids add no keys.
    Returns False for a listen already counted (same id)."""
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
        # Where the server says it served this play from; not known (a restart since, or too long ago): counted in
        # neither the sources nor the first-sound times (it was counted as SSD until 2026-12-07, which made the
        # SSD's slow end look like ~10 s).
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
