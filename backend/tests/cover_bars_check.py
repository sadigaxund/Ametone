"""Letterboxed covers (coverfit.py): bars a downloader padded around a video frame are trimmed; art with a plain
background is left alone. Usage: python backend/tests/cover_bars_check.py"""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from ametone.coverfit import trim_bars  # noqa: E402

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


def frame(w, h):
    """A noisy 'video frame': no even rows or columns."""
    im = Image.effect_noise((w, h), 60).convert("RGB")
    ImageDraw.Draw(im).rectangle((w // 4, h // 4, w // 2, h // 2), fill=(160, 40, 40))
    return im


def boxed(bg, inner, at):
    im = Image.new("RGB", (500, 500), bg)
    im.paste(inner, at)
    return im


lb = trim_bars(boxed((255, 255, 255), frame(500, 281), (0, 110)))
check("white letterbox bars are trimmed to the 16:9 frame", lb.size == (500, 281), lb.size)
lb = trim_bars(boxed((0, 0, 0), frame(500, 281), (0, 109)))
check("black letterbox bars too", lb.size[1] in (281, 282), lb.size)
pb = trim_bars(boxed((0, 0, 0), frame(282, 500), (109, 0)))
check("pillarbox bars (a tall video) are trimmed", pb.size == (282, 500), pb.size)
logo = Image.new("RGB", (500, 500), (255, 255, 255))
ImageDraw.Draw(logo).ellipse((150, 150, 350, 350), fill=(200, 30, 30))
check("a logo on a plain background stays", trim_bars(logo).size == (500, 500))
check("a plain colour stays", trim_bars(Image.new("RGB", (500, 500), (20, 20, 20))).size == (500, 500))
uneven = boxed((255, 255, 255), frame(500, 281), (0, 20))
check("uneven bars (art with a band) stay", trim_bars(uneven).size == (500, 500))
check("square art stays", trim_bars(frame(500, 500)).size == (500, 500))

print(f"\n{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
