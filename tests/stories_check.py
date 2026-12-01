"""
Story text rules (docs/offline-and-settings-design.md, Stats): run with the project venv, no server needed.

Builds every story rule from synthetic stats with long names and checks: at most 3 lines on the smallest card
(a character budget), no full stops, no commas in the big line, a number never splits from its word.
"""
import os
import re
import sys
import tempfile
from datetime import date, datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import stats  # noqa: E402
import stats_report  # noqa: E402

SMALL_CARD_CHARS = 3 * 21   # 17 px extra-bold in the smallest mosaic card: about 21 characters a line

LONG = "An Extremely Long Track Title That Goes On (Live at the Royal Albert Hall)"
now = datetime.now()
items = []
for i in range(40):
    created = (now - timedelta(days=20 + i)).strftime("%Y-%m-%d %H:%M:%S")
    items.append({"id": i + 1, "track_id": f"t{i}", "title": LONG if i == 0 else f"Track {i}", "artists": [LONG if i < 20 else "B"],
                  "albums": ["A"], "genres": ["Ambient"], "year": 1994, "duration": 3720, "favorite": i < 6,
                  "created_at": created, "play_count": 0, "last_played": None, "rel_path": f"x{i}.flac"})

with tempfile.TemporaryDirectory() as d:
    stats.init(d, lambda: [])
    for k in range(6):
        for _ in range(8 if k == 0 else 1):
            stats.record_listen("t0", 3720, True, True, False, "device", 50)
    for day in range(1, 6):
        stats._data["days"][(date.today() - timedelta(days=day)).isoformat()] = {"s": 7200, "p": 3, "t": {"t1": [7200, 3]}}
        for h in range(24):
            stats._data["hours"][0][h] += 900
    for i in range(1, 5):
        stats._data["tracks"][f"t{i}"] = {"s": 1000, "p": 4, "f": 4, "k": 0, "last": now.isoformat()}
    out = stats_report._stories(stats.snapshot(), items, {it["track_id"]: it for it in items})

keys = {s["key"] for s in out}
problems = []
for s in out:
    small = f"{s['short_hi']} {s['rest']}"
    big = f"{s['hi']} {s['rest']}"
    if len(small) > SMALL_CARD_CHARS:
        problems.append(f"{s['key']}: small card text too long ({len(small)} > {SMALL_CARD_CHARS}): {small!r}")
    if "," in big:
        problems.append(f"{s['key']}: comma in the big line: {big!r}")
    for text in (big, s["detail"]):
        if re.search(r"\.(\s|$)", text):
            problems.append(f"{s['key']}: full stop: {text!r}")
        if re.search(r"\d [A-Za-z]", text):
            problems.append(f"{s['key']}: a number splits from its word: {text!r}")
print(f"{len(out)} stories built: {sorted(keys)}")
if problems:
    print("\n".join(problems))
    sys.exit(1)
print("ok")
