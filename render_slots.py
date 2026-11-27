"""
Render scheduler: caps concurrent preview ffmpeg renders and orders the queue.

At most MAX_RENDERS jobs hold a slot at once. Waiting jobs are served FIFO,
except the job whose key the client last reported as audible, which jumps the
queue. A queued job can be cancelled while it waits (its `ctl.cancelled` event
is checked on every wake-up).
"""
import threading
from contextlib import contextmanager
from typing import Optional

from youtube_downloader import RenderCancelled

MAX_RENDERS = 2

_cond = threading.Condition()
_running = 0
_waiting: list = []          # jobs in arrival order
_audible: Optional[str] = None


def set_audible(key: Optional[str]):
    """Record which mix the user is listening to; wakes waiters so it can be promoted."""
    global _audible
    with _cond:
        if _audible != key:
            _audible = key
            _cond.notify_all()


def wake():
    with _cond:
        _cond.notify_all()


def queue_position(job) -> int:
    """0 = next in line (audible first); -1 when not queued."""
    with _cond:
        order = _order()
        return order.index(job) if job in order else -1


def _order() -> list:
    return sorted(_waiting, key=lambda j: 0 if j.key == _audible else 1)  # stable: FIFO within a class


@contextmanager
def render_slot(job):
    """Block (state `queued`) until a slot is free and this job is first in line."""
    global _running
    with _cond:
        _waiting.append(job)
        try:
            while True:
                if job.ctl.cancelled.is_set():
                    raise RenderCancelled()
                if _running < MAX_RENDERS and _order()[0] is job:
                    break
                job.state = "queued"
                _cond.wait(0.5)
        finally:
            _waiting.remove(job)
        _running += 1
    try:
        yield
    finally:
        with _cond:
            _running -= 1
            _cond.notify_all()
