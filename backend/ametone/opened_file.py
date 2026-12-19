"""An audio file opened with the desktop app (DSK-24): what its tags say, or which track of the library it is."""
import base64
import os
from typing import Optional

from .config import DOWNLOAD_DIR
from .jobs import ALLOWED_UPLOAD_EXTS


def _own_track(path: str) -> Optional[str]:
    """The library track whose file this is."""
    if not DOWNLOAD_DIR:
        return None
    from .config import db
    rel = os.path.relpath(os.path.realpath(path), os.path.realpath(DOWNLOAD_DIR))
    if rel.startswith(".."):
        return None
    return next((r["track_id"] for r in db.track_files() if r["rel_path"] == rel and not r["missing"]), None)


def describe(path: str) -> dict:
    """The file's details for the player. Raises ValueError when it is not an audio file."""
    if not os.path.isabs(path) or os.path.splitext(path)[1].lower().lstrip(".") not in ALLOWED_UPLOAD_EXTS or not os.path.isfile(path):
        raise ValueError("not an audio file")
    own = _own_track(path)
    if own:
        return {"track_id": own}
    from . import file_tags
    from .render import normalize_cover, read_cover
    try:
        d = file_tags.details(path)
    except Exception:
        return {}  # no readable tags: it may still play, under its file name
    pic, mime = normalize_cover((read_cover(path) or (None,))[0], 600)
    return {"title": " ".join(d["title"]), "artists": d["artists"] or d["artist"], "album": " ".join(d["album"]), "genres": d["genre"],
            "year": (d["year"] or [""])[0], "duration": d["length"],
            "cover": f"data:{mime};base64,{base64.b64encode(pic).decode()}" if pic else ""}
