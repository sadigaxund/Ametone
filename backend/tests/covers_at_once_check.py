"""LIB-53: many requests for the same new size of a picture all get it. Usage: python backend/tests/covers_at_once_check.py"""
import io
import os
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from PIL import Image  # noqa: E402
from ametone import covers  # noqa: E402

covers.init(tempfile.mkdtemp(prefix="ametone-covers-"))
buf = io.BytesIO()
Image.effect_noise((400, 400), 60).convert("RGB").save(buf, "JPEG")
h = covers.hash_for("t1", "1", buf.getvalue)
errors = []


def one(size):
    try:
        if not covers.sized_hash(h, size):
            errors.append("no picture")
    except Exception as e:  # noqa: BLE001
        errors.append(repr(e))


with ThreadPoolExecutor(16) as pool:
    for size in range(60, 110):
        list(pool.map(one, [size] * 16))
left = [f for _, _, fs in os.walk(covers._dir) for f in fs if f.endswith(".tmp")]
print("ok" if not errors and not left else f"FAIL {len(errors)} of 800 failed, {len(left)} left over: {errors[:1]}")
sys.exit(bool(errors or left))
