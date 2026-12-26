"""LIB-74: Browse groups that stay without songs: made, kept over a restart, removed with their picture, refused when the name
cannot be used. Usage: python backend/tests/kept_groups_check.py"""
import base64
import io
import os
import sys
import tempfile

root = tempfile.mkdtemp(prefix="ametone-kept-")
os.environ.update(SAVE_DIRECTORY=os.path.join(root, "music"), CACHE_DIRECTORY=os.path.join(root, "cache"), AMETONE_AUTH="off", AMETONE_NO_DEFAULT_PLUGINS="1", LIBRARY_WRITE_DELAY="0")
os.makedirs(os.environ["SAVE_DIRECTORY"])
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402
from ametone.app import app  # noqa: E402
from ametone import writeback  # noqa: E402

failed = 0


def check(good, text):
    global failed
    print(("ok   " if good else "FAIL ") + text)
    failed += not good


with TestClient(app, base_url="http://localhost") as c:
    put = lambda **b: c.put("/facets/kept", json=b)  # noqa: E731
    check(c.get("/facets/kept").json() == {"items": []}, "none at first")
    put(field="genre", value="Tango")
    put(field="Instrument", value="Oud")
    put(field="genre", value="AC/DC, Live")
    put(field="genre", value="Tango")
    values = [(k["field"], k["value"]) for k in c.get("/facets/kept").json()["items"]]
    check(sorted(values) == [("Instrument", "Oud"), ("genre", "AC/DC, Live"), ("genre", "Tango")], f"each once: {values}")
    check(put(field="../x", value="a").status_code == 422 and put(field="genre", value="  ").status_code == 422, "a bad field and an empty name are refused")
    buf = io.BytesIO()
    Image.new("RGB", (40, 40), "red").save(buf, "PNG")
    c.put("/facets/genre/Tango/cover", json={"cover_base64": base64.b64encode(buf.getvalue()).decode()})
    check("Tango" in c.get("/facets").json()["genre"], "its picture is listed")
    writeback.flush()
    check(os.path.exists(os.path.join(os.environ["SAVE_DIRECTORY"], ".ametone", "facets", "kept.json")), "kept beside the library")
    put(field="genre", value="Tango", keep=False)
    check("Tango" not in [k["value"] for k in c.get("/facets/kept").json()["items"]] and "Tango" not in c.get("/facets").json()["genre"]
          and c.get("/facets/genre/Tango/cover").status_code == 404, "removed, and its picture with it")
print("ALL PASSED" if not failed else f"FAILED ({failed})")
sys.exit(bool(failed))
