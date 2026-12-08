"""
Demo library (`--demo`): a made-up library with a year of listening, so every Stats chart and story shows
something without downloading or listening first.

It lives in its own folder (`<cache root>/demo/`: `library/` and `cache/`), never the real library. The audio
(quiet generated chord loops, MP3 with an embedded cover) is made once; the sidecars, playlists and stats are
written again on every start, so the listening history always ends today and changes made in the demo reset.
"""
import hashlib
import io
import json
import os
import random
import shutil
import subprocess
from datetime import datetime, timedelta

SEED = 11
TRACKS = [
    # title, artist, album, genre, year
    ("Paper Satellites", "The Low Orbits", "Signal Fires", "Electronic", 2016),
    ("Glass Harbour", "Nocturne Lane", "Harbour Lights", "Ambient", 2012),
    ("Slow River (Live)", "Mara Velde", "Live at the Mill", "Folk", 2019),
    ("Northbound", "Kites & Coast", "Northbound", "Rock", 2014),
    ("Weightless Hours", "Orla Fenn", "Weightless", "Ambient", 2021),
    ("Amber Room", "Saff Arden", "Amber", "Jazz", 1998),
    ("Coastline", "Iris Malo", "Tidal", "Electronic", 2018),
    ("Low Tide Radio", "Hollow Pines", "Radio Nights", "Rock", 2009),
    ("Midnight Ferry", "Orla Fenn", "Weightless", "Ambient", 2021),
    ("Copper Sky", "The Low Orbits", "Signal Fires", "Electronic", 2016),
    ("Lanterns", "Nocturne Lane", "Harbour Lights", "Ambient", 2012),
    ("Sundial", "Mara Velde", "Field Songs", "Folk", 2011),
    ("Static Bloom", "Kites & Coast", "Northbound", "Rock", 2014),
    ("Blue Hour", "Saff Arden", "Amber", "Jazz", 1998),
    ("Undertow", "Iris Malo", "Tidal", "Electronic", 2018),
    ("Pine Smoke", "Hollow Pines", "Radio Nights", "Rock", 2009),
    ("Quiet Machines", "Orla Fenn", "Quiet Machines", "Electronic", 2023),
    ("Second Light", "Orla Fenn", "Quiet Machines", "Electronic", 2023),
    ("Velvet Static", "The Low Orbits", "Orbitals", "Electronic", 2020),
    ("Harbour Bells", "Nocturne Lane", "Harbour Lights", "Ambient", 2012),
    ("Old Roads", "Mara Velde", "Field Songs", "Folk", 2011),
    ("Night Shift", "Saff Arden", "Late Sets", "Jazz", 1987),
    ("Moth Waltz", "Saff Arden", "Late Sets", "Jazz", 1987),
    ("Paper Moon Drive", "Kites & Coast", "Overpass", "Rock", 1994),
    ("Grey Weather", "Hollow Pines", "Overcast", "Rock", 2005),
    ("Seafoam", "Iris Malo", "Tidal", "Electronic", 2018),
    ("Afterglow", "Orla Fenn", "Quiet Machines", "Electronic", 2024),
    ("Lighthouse Keeper", "Nocturne Lane", "Keepers", "Ambient", 2025),
    ("Small Hours", "The Low Orbits", "Orbitals", "Electronic", 2025),
    ("River Stones", "Mara Velde", "Keepers", "Folk", 2025),
    ("Cassette Summer", "Kites & Coast", "Overpass", "Rock", 1976),
    ("Long Exposure", "Iris Malo", "Long Exposure", "Electronic", 2026),
]
FAVOURITES = {0, 2, 5, 9, 12, 21, 23, 24}         # 21, 23, 24 go quiet (not played in 90+ days)
QUIET = {21, 23, 24}
FRESH = {27, 28, 29, 31}                          # added in the last weeks, never played
REPEAT = 0                                        # finished over and over
ALWAYS_FINISHED = {1, 4, 8, 16}                   # finished, never skipped
SKIPPED = {13, 25}
NOTES = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88]  # C major
PALETTE = ["#ff1f5a", "#5b2be0", "#0f9b8e", "#e8792a", "#3a7bd5", "#c2185b", "#7a9b0f", "#8e44ad"]


def paths(cache_root: str) -> tuple:
    """(library dir, cache dir) of the demo under a cache root."""
    base = os.path.join(os.path.abspath(os.path.expanduser(cache_root)), "demo")
    return os.path.join(base, "library"), os.path.join(base, "cache")


def prepare(cache_root: str, reset: bool = False) -> tuple:
    """Make (or refresh) the demo library; returns (library dir, cache dir) for the server to use."""
    library, cache = paths(cache_root)
    if reset:
        shutil.rmtree(os.path.dirname(library), ignore_errors=True)
    os.makedirs(cache, exist_ok=True)
    data = os.path.join(library, ".ametone")
    meta = os.path.join(data, "meta")
    playlists = os.path.join(data, "playlists")
    stats_dir = os.path.join(data, "stats")
    for d in (meta, playlists, stats_dir):
        os.makedirs(d, exist_ok=True)
    rng = random.Random(SEED)
    now = datetime.now()
    tracks = []
    for i, (title, artist, album, genre, year) in enumerate(TRACKS):
        tid = f"demo{i:03d}"
        rel = f"{artist} - {title}.mp3".replace("/", "-")
        duration = rng.randint(150, 330)
        path = os.path.join(library, rel)
        if not os.path.exists(path):
            _make_audio(path, i, duration, title, artist, album)
        tracks.append({"i": i, "tid": tid, "rel": rel, "title": title, "artist": artist, "album": album,
                       "genre": genre, "year": year, "duration": _duration(path) or duration,
                       "created": now - timedelta(days=(rng.randint(2, 40) if i in FRESH else rng.randint(70, 360)),
                                                  hours=rng.randint(0, 23))})
    made = datetime.fromtimestamp(int(min(os.path.getmtime(os.path.join(library, t["rel"])) for t in tracks)))
    data = _stats(tracks, now, random.Random(SEED + 1))
    tags = _custom_tags(tracks, random.Random(SEED + 2))
    for t in tracks:
        st = data["tracks"].get(t["tid"])
        _write(os.path.join(meta, f"{t['tid']}.json"), {
            "schema_version": 2, "track_id": t["tid"], "youtube_id": t["tid"], "source_url": f"upload:{t['tid']}",
            "rel_path": t["rel"], "filename": t["rel"], "original_rel": None, "duration": t["duration"], "effects": {},
            "metadata": {"title": t["title"], "album": t["album"], "albums": [t["album"]], "year": str(t["year"]),
                         "composer": None, "artists": [t["artist"]], "genres": [t["genre"]], "delimiter": "|",
                         "custom_tags": tags[t["tid"]]},
            "stats": {"play_count": st["p"] if st else 0, "last_played": st["last"] if st else None},
            "favorite": t["i"] in FAVOURITES,
            "created_at": t["created"].isoformat(timespec="seconds"),
            # Counted back from when the audio was made, not from now: the version stays the same across restarts,
            # so offline copies and covers from the last start still match (2026-12-08: every start re-downloaded every
            # kept track). --demo-reset makes new audio, and so new versions.
            "updated_at": (made + (t["created"] - now)).isoformat(timespec="seconds"),
        })
    for n, (pid, name, picks) in enumerate([("demo-late", "Late Night", [1, 4, 8, 11, 19, 21, 22]),
                                            ("demo-focus", "Focus", [0, 6, 9, 14, 16, 17, 18, 26])]):
        _write(os.path.join(playlists, f"{pid}.json"), {
            "id": pid, "name": name, "kind": "manual", "filters": [], "sort": {},
            "track_ids": [f"demo{k:03d}" for k in picks], "has_cover": False, "position": n,
            "updated_at": now.isoformat(timespec="seconds")})
    _write(os.path.join(stats_dir, "stats.json"), data)
    return library, cache


MOODS = ("Calm", "Bright", "Dark", "Dreamy", "Warm", "Restless")
KEYS = ("C major", "A minor", "G major", "E minor", "D major", "B minor", "F major", "D minor")
LABELS = ("Tidewater Records", "Low Light", "Harbour Sound")


def _custom_tags(tracks: list, r: random.Random) -> dict:
    """Custom tags on every demo track, for the tag editor, filters, sort and Browse by any field: Track (numbered in
    album order), Mood, BPM, Key, and a Label on most."""
    out, seen = {}, {}
    for t in tracks:
        n = seen[t["album"]] = seen.get(t["album"], 0) + 1
        tags = [{"key": "Track", "value": str(n)}, {"key": "Mood", "value": r.choice(MOODS)},
                {"key": "BPM", "value": str(r.randint(68, 132))}, {"key": "Key", "value": r.choice(KEYS)}]
        if r.random() < 0.8:
            tags.append({"key": "Label", "value": r.choice(LABELS)})
        out[t["tid"]] = tags
    return out


def _write(path: str, doc: dict) -> None:
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False)
    os.replace(tmp, path)


def _duration(path: str):
    try:
        from mutagen.mp3 import MP3
        return round(MP3(path).info.length, 2)
    except Exception:
        return None


def _make_audio(path: str, i: int, seconds: int, title: str, artist: str, album: str) -> None:
    """A soft chord loop: four chords of three sines, each bar swelling in and out (no clicks at the changes). Mono
    MP3, 96 kbps."""
    r = random.Random(SEED * 100 + i)
    bar = 60 / r.randint(70, 110) * 4
    chords = [r.sample(range(7), 3) for _ in range(4)]
    parts = []
    for k, c in enumerate(chords):
        tones = "+".join(f"sin(2*PI*{NOTES[n] / (2 if v == 0 else 1):.2f}*t)" for v, n in enumerate(c))
        parts.append(f"eq(mod(floor(t/{bar:.3f}),4),{k})*({tones})")
    expr = (f"0.12*sin(PI*mod(t,{bar:.3f})/{bar:.3f})*({'+'.join(parts)})"
            f"*min(1,t/2)*min(1,({seconds}-t)/3)")
    tmp = path + ".part.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc=exprs='{expr}':s=44100:d={seconds}",
                    "-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k", tmp], check=True)
    try:
        from mutagen.id3 import APIC, ID3, TALB, TIT2, TPE1
        tags = ID3()
        tags.add(TIT2(encoding=3, text=title))
        tags.add(TPE1(encoding=3, text=artist))
        tags.add(TALB(encoding=3, text=album))
        tags.add(APIC(encoding=3, mime="image/jpeg", type=3, desc="Cover", data=_cover(album)))
        tags.save(tmp)
    except Exception:
        pass
    os.replace(tmp, path)


def _cover(album: str) -> bytes:
    """A two-colour gradient with the album's initials, 500 px JPEG."""
    from PIL import Image, ImageDraw, ImageFont
    h = int(hashlib.md5(album.encode()).hexdigest(), 16)
    a, b = PALETTE[h % len(PALETTE)], PALETTE[(h // 7) % len(PALETTE)]
    ca, cb = (tuple(int(c[k:k + 2], 16) for k in (1, 3, 5)) for c in (a, b))
    img = Image.new("RGB", (500, 500))
    px = img.load()
    for y in range(500):
        for x in range(0, 500, 4):
            k = (x + y) / 1000
            col = tuple(int(ca[j] * (1 - k) + cb[j] * k * 0.55) for j in range(3))
            for dx in range(4):
                px[x + dx, y] = col
    d = ImageDraw.Draw(img)
    text = "".join(w[0] for w in album.split()[:2]).upper()
    try:
        font = ImageFont.load_default(size=170)
    except TypeError:
        font = ImageFont.load_default()
    d.text((250, 250), text, fill=(255, 255, 255), font=font, anchor="mm")
    out = io.BytesIO()
    img.save(out, "JPEG", quality=85)
    return out.getvalue()


def _stats(tracks: list, now: datetime, r: random.Random) -> dict:
    """A year of listening in the stats store's format (stats.py), ending today."""
    from .stats import SOURCES, TTFS_BUCKETS, _bucket
    played = [t for t in tracks if t["i"] not in FRESH]
    weights = [6 if t["i"] == REPEAT else 3 if t["artist"] == "Orla Fenn" else 1 for t in played]
    days, hours = {}, [[0.0] * 24 for _ in range(7)]
    per = {}
    today = now.date()
    for back in range(364, -1, -1):
        d = today - timedelta(days=back)
        streak_run = back <= 12                                  # the last 13 days: every day (a streak)
        if not streak_run and r.random() < (0.45 if d.weekday() < 5 else 0.3):
            continue
        n = r.randint(3, 9) + (4 if d.weekday() >= 5 else 0)
        # Today always has over an hour, mostly one artist: the month's stories show even on the 1st.
        if back == 0:
            n = 22
        orla = [t for t in played if t["artist"] == "Orla Fenn" and t["i"] not in SKIPPED]
        day = {"s": 0.0, "p": 0, "t": {}}
        for _ in range(n):
            t = r.choice(orla) if back == 0 and r.random() < 0.7 else r.choices(played, weights)[0]
            if t["i"] in QUIET and back < 100:
                continue
            finished = t["i"] in ALWAYS_FINISHED or t["i"] == REPEAT or (t["i"] not in SKIPPED and r.random() < 0.7)
            secs = t["duration"] if finished else t["duration"] * r.uniform(0.1, 0.6)
            hour = r.choices(range(24), [1, 1, 0, 0, 0, 0, 0, 1, 2, 3, 3, 3, 2, 3, 4, 4, 4, 3, 3, 4, 6, 7, 6, 3])[0]
            if d.weekday() == 6 and r.random() < 0.5:
                hour = r.randint(19, 22)                         # Sunday evenings lead
            day["s"] += secs
            day["p"] += 1
            cell = day["t"].setdefault(t["tid"], [0.0, 0])
            cell[0] += secs
            cell[1] += 1
            hours[d.weekday()][hour] += secs
            p = per.setdefault(t["tid"], {"s": 0.0, "p": 0, "f": 0, "k": 0, "last": None})
            p["s"] += secs
            p["p"] += 1
            p["f"] += 1 if finished else 0
            p["k"] += 0 if finished else 1
            p["last"] = datetime(d.year, d.month, d.day, hour, r.randint(0, 59)).isoformat(timespec="seconds")
        if day["p"]:
            day["s"] = round(day["s"], 1)
            # Background Sound on some evenings (Stats › Ambience Listened).
            if r.random() < 0.45:
                mix = r.choice(["night", "window", "cabin", "highway", "shore"])
                day["a"] = float(r.randint(10, 90) * 60)
                day["am"] = {mix: day["a"]}
            days[d.isoformat()] = day
    plays = sum(v["p"] for v in days.values())
    share = {"device": 0.31, "ssd": 0.5, "hdd": 0.06, "compact": 0.13}
    centre = {"device": 40, "ssd": 180, "hdd": 6800, "compact": 150}
    ttfs = {}
    for s in SOURCES:
        hist = [0] * TTFS_BUCKETS
        for _ in range(int(plays * share[s])):
            hist[_bucket(centre[s] * r.lognormvariate(0, 0.45))] += 1
        ttfs[s] = hist
    streamed = {}
    for back in range(12):
        m = (today.replace(day=1) - timedelta(days=back * 30)).strftime("%Y-%m")
        streamed[m] = int(r.uniform(9, 31) * 1e9)
    return {"version": 1, "days": days, "hours": [[round(x, 1) for x in row] for row in hours], "tracks": per,
            "counters": {"sources": {s: int(plays * share[s]) for s in SOURCES}, "wakeups": 11, "ttfs": ttfs,
                         "streamed": streamed, "compact_saved": int(17.9e9),
                         "preview": {"reused": 640, "rendered": 360}}}
