"""Letterboxed covers: a video frame padded into a square with even bars (owner, 2026-12-09: files from some
downloaders embed a 16:9 thumbnail inside white or black bars, and the player showed the bars).

`trim_bars` removes such bars and keeps the picture inside. It acts only when the pattern is clear, so ordinary album
art is left alone: two opposite sides (top and bottom, or left and right) each have a bar of one even colour, at least
4% of the side, about as thick as each other and of the same colour, and what is left has a video's shape (wider
than 6:5 between top and bottom bars; narrower than 5:6 between side bars), and the picture reaches the other two
edges (a logo floating on a plain background is art, not a padded frame).
"""
from typing import Optional

_TOL = 14          # how far a pixel may stray from the bar's colour (JPEG noise) on a 0-255 scale
_MIN = 0.04        # a bar is at least this share of the side


def _bar(a, from_start: bool) -> int:
    """How many rows of `a` (rows x cols x 3), from the start or the end, are one even colour, the first row's."""
    import numpy as np
    rows = a if from_start else a[::-1]
    ref = rows[0].mean(axis=0)
    n = 0
    for r in rows:
        if np.abs(r - ref).max() > _TOL:
            break
        n += 1
    return n


def _pair(a) -> Optional[tuple]:
    """(start, end) bar sizes along the first axis of `a`, when they look like letterbox bars, else None."""
    import numpy as np
    size = a.shape[0]
    top, bottom = _bar(a, True), _bar(a, False)
    if top < size * _MIN or bottom < size * _MIN or top + bottom >= size * 0.8:
        return None
    if abs(top - bottom) > size * 0.04 + 2:
        return None
    if np.abs(a[0].mean(axis=0) - a[-1].mean(axis=0)).max() > _TOL:
        return None
    return top, bottom


def _fills_edges(inner, colour) -> bool:
    """Whether the picture `inner` (rows x cols x 3) reaches its left and right edges: at most half of each edge
    column is the bar colour."""
    import numpy as np
    for col in (inner[:, 0], inner[:, -1]):
        if (np.abs(col - colour).max(axis=1) <= _TOL).mean() > 0.5:
            return False
    return True


def trim_bars(img):
    """`img` (a Pillow RGB image) without letterbox or pillarbox bars; the same image when there are none."""
    try:
        import numpy as np
        a = np.asarray(img.convert("RGB"), dtype=np.int16)
    except Exception:
        return img
    h, w = a.shape[0], a.shape[1]
    if h < 32 or w < 32:
        return img
    tb = _pair(a)
    if tb and w / (h - tb[0] - tb[1]) >= 1.2 and _fills_edges(a[tb[0]:h - tb[1]], a[0].mean(axis=0)):
        return img.crop((0, tb[0], w, h - tb[1]))
    t = a.transpose(1, 0, 2)
    lr = _pair(t)
    if lr and (w - lr[0] - lr[1]) / h <= 5 / 6 and _fills_edges(t[lr[0]:w - lr[1]], t[0].mean(axis=0)):
        return img.crop((lr[0], 0, w - lr[1], h))
    return img
