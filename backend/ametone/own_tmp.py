"""Names for temporary files."""
import threading


def own_tmp(path: str) -> str:
    """A temporary name beside `path` that no other thread uses: two requests may make the same file at once."""
    return f"{path}.{threading.get_ident()}.tmp"
