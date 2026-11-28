"""
Render scheduler: caps concurrent preview ffmpeg renders and orders the queue.

At most MAX_RENDERS jobs hold a slot at once. Waiting jobs are served by class,
FIFO within a class:
  0. tails (ephemeral renders from a playhead position, only ever for the mix being heard)
  1. the full render of the audible mix (the key the client last reported as audible)
  2. everything else (background renders)
A tail never waits behind background work: when both slots are busy, the newest background
render is pre-empted (`preempted` + its ffmpeg cancelled; `preview_render._run` requeues it and it
restarts from scratch later). With no background render, an older tail that the new one supersedes
(a seek, a newer switch) is cancelled instead. The cap of MAX_RENDERS ffmpeg processes is never exceeded: a
pre-empted job's ffmpeg is reaped before its slot is released.
A queued job can be cancelled while it waits (its `ctl.cancelled` event is checked on
every wake-up).
"""
import logging
import threading
from contextlib import contextmanager
from typing import Optional

from youtube_downloader import RenderCancelled

log = logging.getLogger("youtify")

MAX_RENDERS = 2

_cond = threading.Condition()
_running = 0
_waiting: list = []          # jobs in arrival order
_holders: list = []          # jobs holding a slot, in acquisition order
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


def _klass(job) -> int:
    if getattr(job, "tail_from", None) is not None:
        return 0
    return 1 if job.key == _audible else 2


def _order() -> list:
    return sorted(_waiting, key=_klass)  # stable: FIFO within a class


def _preempt_for_tail():
    """Both slots are taken and a tail waits (caller holds _cond). Free one: pre-empt the newest background render
    (requeued, restarts later); failing that, drop a tail it supersedes (a seek or a newer switch: that tail is cancelled)."""
    if any(h.preempted or h.cancel_requested for h in _holders):
        return                                   # one is already on its way out
    victims = [h for h in _holders if _klass(h) == 2 and not h.ctl.cancelled.is_set()]
    if victims:
        v = victims[-1]
        v.preempted = True
        log.info("preview %s %s: pre-empted for an audible tail (restarts later)", v.video_id, v.quality)
        v.ctl.cancel()
        return
    old_tails = [h for h in _holders if _klass(h) == 0 and not h.ctl.cancelled.is_set()]
    if old_tails:
        v = old_tails[0]
        v.cancel_requested = True
        log.info("preview %s %s: tail from %.1f s superseded by a newer tail", v.video_id, v.quality, v.tail_from)
        v.ctl.cancel()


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
                if _klass(job) == 0 and _running >= MAX_RENDERS:
                    _preempt_for_tail()
                _cond.wait(0.5)
        finally:
            _waiting.remove(job)
        _running += 1
        _holders.append(job)
    try:
        yield
    finally:
        with _cond:
            _running -= 1
            if job in _holders:
                _holders.remove(job)
            _cond.notify_all()
