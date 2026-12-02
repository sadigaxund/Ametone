"""One-time moves from the old Youtify names to Ametone (3.4.0). Delete this module in the release after.

Safety rules, the library's folder above all (it holds the archived originals and every sidecar):
- Never copy and never delete a file. A folder moves by one rename on the same disk, which happens whole or not at all.
- The old name stays as a link to the new folder, so a downgrade to a Youtify version still finds everything.
- Anything unexpected (no permission, both folders holding files) changes nothing: the old folder keeps being used,
  or the new one if it already holds files, and the log says why.
"""
import logging
import os

log = logging.getLogger("uvicorn.error")

OLD_LIB, NEW_LIB = ".youtify", ".ametone"

_done: dict = {}


def _has_files(path: str) -> bool:
    for _root, _dirs, files in os.walk(path):
        if files:
            return True
    return False


def _remove_empty_tree(path: str) -> None:
    """Remove a tree of empty folders. os.rmdir refuses a folder with anything in it, so no file can be lost."""
    for root, _dirs, _files in os.walk(path, topdown=False):
        os.rmdir(root)


def move_dir(old: str, new: str, what: str) -> str:
    """Move `old` to `new` once and return the folder to use (see the module rules)."""
    if os.path.islink(old) and os.path.realpath(old) == os.path.realpath(new):
        return new  # moved before; the link is the one we left
    if not os.path.lexists(old):
        return new
    if os.path.lexists(new):
        if _has_files(new):
            log.warning("%s: both %s and %s exist; using %s and leaving %s untouched", what, old, new, new, old)
            return new
        try:
            _remove_empty_tree(new)  # an empty one, e.g. from an interrupted start
        except OSError as e:
            log.warning("%s: could not clear the empty %s (%s); still using %s", what, new, e, old)
            return old
    try:
        os.rename(old, new)
    except OSError as e:
        log.warning("%s: could not rename %s to %s (%s); still using %s", what, old, new, e, old)
        return old
    try:
        os.symlink(os.path.basename(new), old)  # relative: survives the volume being mounted elsewhere
    except OSError as e:
        log.info("%s: moved to %s (no link left at the old name: %s)", what, new, e)
    else:
        log.info("%s: moved %s to %s (the old name now links to it)", what, old, new)
    return new


def lib_data(library_dir: str) -> str:
    """The library's own data folder (originals, sidecars, playlists, stats, covers, presets), moved to its new
    name on first use. Every caller goes through here, so the move happens before anything creates folders."""
    key = os.path.abspath(library_dir)
    if key not in _done:
        _done[key] = move_dir(os.path.join(key, OLD_LIB), os.path.join(key, NEW_LIB), "Library data")
    return _done[key]


def is_lib_data_name(name: str) -> bool:
    """A folder discovery must skip: the data folder under either name."""
    return name in (OLD_LIB, NEW_LIB)


def env(name: str, default: str = "") -> str:
    """AMETONE_<name>, else the old YOUTIFY_<name> (a NAS or script set up before the rename keeps working)."""
    return os.environ.get(f"AMETONE_{name}") or os.environ.get(f"YOUTIFY_{name}") or default


def default_cache() -> str:
    """The cache folder used when none is given: ~/.cache/ametone, moved from ~/.cache/youtify once (Compact copies,
    settings and remote-server tokens live there; rebuilding them takes long, so they move instead)."""
    return move_dir(os.path.expanduser("~/.cache/youtify"), os.path.expanduser("~/.cache/ametone"), "Cache")
