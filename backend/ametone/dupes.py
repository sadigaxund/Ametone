"""
Is this file already in the library? (Imports, docs/plan.md: a folder chosen twice, or the library's own folder
chosen as a source, must not add copies.) Two files are the same when they have the same size and the same first and
last 64 KB: exact copies match, and nothing else in a music library realistically does. Only library files of the
same size are read, so an import reads almost nothing back from the music disk.
"""
import filecmp
import hashlib
import os

from .config import DOWNLOAD_DIR, db

_EDGE = 64 * 1024


def fingerprint(path: str) -> str:
    size = os.path.getsize(path)
    h = hashlib.sha1(str(size).encode())
    with open(path, "rb") as fh:
        h.update(fh.read(_EDGE))
        if size > 2 * _EDGE:
            fh.seek(-_EDGE, os.SEEK_END)
            h.update(fh.read(_EDGE))
    return h.hexdigest()


def same_bytes(a: str, b: str) -> bool:
    try:
        return filecmp.cmp(a, b, shallow=False)
    except OSError:
        return False


def full_hash(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


class Index:
    """The library's audio files by size, built once per import request."""

    def __init__(self):
        self.by_size: dict[int, list[tuple[str, dict]]] = {}
        self._fp: dict[str, str] = {}
        for it in db.get_library():
            rel = it.get("rel_path")
            if not rel or it.get("missing"):  # a lost track: whatever is in its place now is not its file
                continue
            p = os.path.join(DOWNLOAD_DIR, rel)
            try:
                self.by_size.setdefault(os.path.getsize(p), []).append((p, it))
            except OSError:
                continue

    def find(self, path: str):
        """The library item `path` is a copy of, or None."""
        size = os.path.getsize(path)
        cands = self.by_size.get(size)
        if not cands:
            return None
        fp = fingerprint(path)
        for p, it in cands:
            if p not in self._fp:
                try:
                    self._fp[p] = fingerprint(p)
                except OSError:
                    continue
            # The print reads only the size and both ends: a match is confirmed byte for byte, so a different file
            # made to share them is never taken for a copy (and dropped, or its original deleted after import).
            if self._fp[p] == fp and same_bytes(path, p):
                return it
        return None

    def known(self, size: int, fp: str):
        """The library item with this size and fingerprint (computed by the page the same way), or None."""
        for p, it in self.by_size.get(size, []):
            if p not in self._fp:
                try:
                    self._fp[p] = fingerprint(p)
                except OSError:
                    continue
            if self._fp[p] == fp:
                return it
        return None

    def add(self, path: str, item: dict):
        try:
            self.by_size.setdefault(os.path.getsize(path), []).append((path, item))
        except OSError:
            pass
