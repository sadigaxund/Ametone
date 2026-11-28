"""
Preview render jobs.

One job per preview cache key (`prev_<vid>_<hash>[_fast]`) owns the ffmpeg
pipeline that renders it, so concurrent identical requests share one process.
The job renders into `<final>.part`; /stream tails that file while it grows
(play-while-rendering) and, once the render finishes, the file is atomically
renamed to its final name so later requests get a normal Range-seekable
FileResponse.

Lifecycle: a job lives on its own thread, independent of any HTTP request, and
runs to completion. It only stops through an explicit cancel (mix removed, new
source loaded, server shutdown): ffmpeg is terminated and reaped and `.part`
removed. `render_slots` caps concurrent renders and queues the rest.

Tail jobs (`tail_from` set) are the ephemeral renders of a mix from a playhead position
(R15). They write `<final>.part` like any job, but are never renamed to the cached mix:
the `.part` is the only file, served by `tail()`, and is removed when the tail is
cancelled, superseded, its source is dropped, nobody has touched it for TAIL_IDLE
seconds, or the server shuts down.
"""
import os
import glob
import time
import logging
import threading
from typing import Callable, Dict, Optional

from youtube_downloader import RenderCancelled, RenderControl
from render_slots import wake, queue_position

log = logging.getLogger("youtify")

ERROR_KEEP = 60.0       # how long a failed job stays queryable
TAIL_IDLE = 60.0        # an untouched tail (client gone) is reaped after this long
_jobs: Dict[str, "PreviewJob"] = {}
_lock = threading.Lock()


def _fmt(sec: float) -> str:
    sec = int(sec)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


class PreviewJob:
    def __init__(self, key: str, video_id: str, quality: str, final: str,
                 tail_from: Optional[float] = None, base_key: Optional[str] = None):
        self.key = key
        self.tail_from = tail_from          # None = a normal full render
        self.base_key = base_key or key     # the mix a tail belongs to
        self.preempted = False              # asked to give up its slot; requeued by _run
        self.cancel_requested = False       # an explicit cancel (beats a pre-emption)
        self.touched = time.monotonic()
        self.video_id = video_id
        self.quality = quality
        self.final = final
        self.part = final + ".part"
        self.state = "preparing"          # preparing | queued | rendering | done | error | cancelled
        self.percent = 0.0
        self.seconds = 0.0                # output seconds written by the streamable (final) step
        self.duration = 0.0
        self.streamable = False
        self.error: Optional[str] = None
        self.http_status = 500
        self.ctl = RenderControl()
        self.finished_at = 0.0
        self._last_logged = 0

    @property
    def finished(self) -> bool:
        return self.state in ("done", "error", "cancelled")

    def reset_progress(self):
        self.percent = 0.0
        self.seconds = 0.0
        self.streamable = False
        self._last_logged = 0

    def touch(self):
        self.touched = time.monotonic()

    def on_progress(self, percent: float, seconds: float, is_final: bool):
        self.state = "rendering"
        self.percent = round(percent, 1)
        if is_final:
            self.streamable = True
            self.seconds = seconds
        step = int(percent // 10) * 10
        if step > self._last_logged:
            self._last_logged = step
            span = f" ({_fmt(seconds)} / {_fmt(self.duration)})" if is_final and self.duration else ""
            log.info("preview %s %s: rendering %d%%%s", self.video_id, self.quality, step, span)

    def snapshot(self, cache_percent: Optional[float] = None) -> dict:
        whole = self.duration - (self.tail_from or 0.0)     # seconds a finished render holds
        out = {
            "status": self.state,
            "percent": 100.0 if self.state == "done" else self.percent,
            "rendered_seconds": whole if self.state == "done" else round(self.seconds, 1),
            "duration": self.duration,
            "streamable": self.streamable and self.state == "rendering",
        }
        if self.tail_from is not None:
            out["from"] = self.tail_from
        if self.state == "preparing" and cache_percent is not None:
            out["cache_percent"] = cache_percent
        if self.state == "queued":
            out["queue_position"] = queue_position(self)
        if self.error:
            out["message"] = self.error
        return out


def get_job(key: str) -> Optional[PreviewJob]:
    with _lock:
        return _jobs.get(key)


def start_job(key: str, video_id: str, quality: str, final: str,
              work: Callable[[PreviewJob], None],
              tail_from: Optional[float] = None, base_key: Optional[str] = None) -> PreviewJob:
    """Return the live job for `key`, starting it (in a daemon thread) if there is none.

    `work(job)` does the actual download + render into `job.part` and raises
    on failure; the job finalizes (rename / error state / cleanup) itself.
    """
    with _lock:
        job = _jobs.get(key)
        if job is not None and not (job.finished and job.state != "done"):
            if job.tail_from is None or job.state != "done" or os.path.exists(job.part):
                job.touch()
                return job
        job = PreviewJob(key, video_id, quality, final, tail_from, base_key)
        _jobs[key] = job
    _ensure_reaper()
    threading.Thread(target=_run, args=(job, work), daemon=True,
                     name=f"preview-{key}").start()
    return job


def _run(job: PreviewJob, work: Callable[[PreviewJob], None]):
    while _attempt(job, work):
        pass            # pre-empted by an audible tail: go to the back of the queue and start over


def _attempt(job: PreviewJob, work: Callable[[PreviewJob], None]) -> bool:
    """One try at the job; True when it was pre-empted and must run again."""
    requeue = False
    try:
        work(job)
        if job.ctl.cancelled.is_set():
            raise RenderCancelled()
        if job.tail_from is None:
            os.replace(job.part, job.final)      # atomic publish (tails keep their .part)
        job.state = "done"
        job.percent = 100.0
        log.info("preview %s %s: %s complete", job.video_id, job.quality,
                 "tail render" if job.tail_from is not None else "render")
    except RenderCancelled:
        if job.preempted and not job.cancel_requested:
            requeue = True
            job.preempted = False
            job.ctl = RenderControl()
            job.reset_progress()
            job.state = "queued"
        else:
            job.state = "cancelled"
            job.error = "Preview render was cancelled."
    except Exception as e:
        job.state = "error"
        job.error = getattr(e, "detail", None) or str(e)
        job.http_status = getattr(e, "status_code", 500)
        log.warning("preview %s %s: render failed: %s", job.video_id, job.quality, job.error)
    finally:
        if requeue or job.state != "done":
            try:
                os.remove(job.part)
            except OSError:
                pass
        if not requeue:
            job.finished_at = time.monotonic()
            with _lock:
                # Done/cancelled jobs are derivable from the file (or just idle); failed ones stay briefly so pollers see why.
                # A finished tail stays (its .part is the data) until it is cancelled or reaped.
                keep_done = job.state == "done" and job.tail_from is not None
                if (job.state == "cancelled" or (job.state == "done" and not keep_done)) and _jobs.get(job.key) is job:
                    del _jobs[job.key]
                for k, j in list(_jobs.items()):
                    if j.finished and j.state != "done" and time.monotonic() - j.finished_at > ERROR_KEEP:
                        del _jobs[k]
    return requeue


def _drop_tail_file(j: PreviewJob):
    try:
        os.remove(j.part)
    except OSError:
        pass


def cancel_matching(pred: Callable[[PreviewJob], bool]) -> int:
    """Cancel matching unfinished renders and drop matching finished tails (and their files)."""
    with _lock:
        victims = [j for j in _jobs.values() if not j.finished and pred(j)]
        spent = [j for j in _jobs.values() if j.finished and j.tail_from is not None and pred(j)]
        for j in spent:
            if _jobs.get(j.key) is j:
                del _jobs[j.key]
    for j in spent:
        _drop_tail_file(j)
    for j in victims:
        j.cancel_requested = True
        j.ctl.cancel()
    wake()
    return len(victims) + len(spent)


_reaper_started = False


def _ensure_reaper():
    global _reaper_started
    with _lock:
        if _reaper_started:
            return
        _reaper_started = True
    threading.Thread(target=_reap_loop, daemon=True, name="tail-reaper").start()


def _reap_loop():
    """A client that vanished (tab closed) never cancels its tail: reap tails nobody touches."""
    while True:
        time.sleep(5.0)
        now = time.monotonic()
        cancel_matching(lambda j: j.tail_from is not None and now - j.touched > TAIL_IDLE)


def cancel_all(wait: float = 0.0) -> int:
    """Cancel every unfinished render. With `wait` (shutdown), block until the jobs have reaped
    their ffmpeg and removed their `.part` (daemon threads would otherwise die mid-cleanup)."""
    with _lock:
        victims = [j for j in _jobs.values() if not j.finished]
    n = cancel_matching(lambda j: True)
    deadline = time.monotonic() + wait
    for j in victims:
        while not j.finished and time.monotonic() < deadline:
            time.sleep(0.05)
        if j.finished or wait:
            try:
                os.remove(j.part)
            except OSError:
                pass
    return n


def purge_stale_parts(cache_dir: str):
    """Startup: drop `.part` leftovers of a crashed server (previews + checkpoints)."""
    for pat in (os.path.join(cache_dir, "prev_*.part"),
                os.path.join(cache_dir, "ckpt", "*.part")):
        for f in glob.glob(pat):
            try:
                os.remove(f)
            except OSError:
                pass


def tail(job: PreviewJob, chunk: int = 256 * 1024):
    """Yield the growing `.part` file until the render ends (then drain the rest)."""
    f = None
    try:
        while True:
            if f is None:
                try:
                    f = open(job.part, "rb")
                except FileNotFoundError:
                    if job.finished and job.tail_from is not None:
                        return
                    if job.finished:
                        try:
                            f = open(job.final, "rb")   # renamed between checks
                        except FileNotFoundError:
                            return
                    else:
                        time.sleep(0.1)
                        continue
            ended = job.finished          # sampled BEFORE the read, so the final bytes are not missed
            job.touched = time.monotonic()
            data = f.read(chunk)
            if data:
                yield data
                continue
            if ended:
                return
            time.sleep(0.1)
    finally:
        if f is not None:
            f.close()
