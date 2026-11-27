"""
Preview render jobs.

One job per preview cache key (`prev_<vid>_<hash>[_fast]`) owns the ffmpeg
pipeline that renders it, so concurrent identical requests share one process.
The job renders into `<final>.part`; /stream tails that file while it grows
(play-while-rendering) and, once the render finishes, the file is atomically
renamed to its final name so later requests get a normal Range-seekable
FileResponse.

Abandon policy: a job lives on its own thread, independent of any HTTP request.
Every status poll / prepare / stream read refreshes its "interest" lease; if
nobody has looked at it for INTEREST_TTL seconds the render is cancelled (ffmpeg
terminated and reaped, `.part` removed). A render someone still polls, or whose
stream is still being read, always runs to completion.
"""
import os
import glob
import time
import logging
import threading
from typing import Callable, Dict, Optional

from youtube_downloader import RenderCancelled, RenderControl

log = logging.getLogger("youtify")

INTEREST_TTL = 20.0     # seconds without any client looking before a render is cancelled
ERROR_KEEP = 60.0       # how long a failed job stays queryable
_jobs: Dict[str, "PreviewJob"] = {}
_lock = threading.Lock()


def _fmt(sec: float) -> str:
    sec = int(sec)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


class PreviewJob:
    def __init__(self, key: str, video_id: str, quality: str, final: str):
        self.key = key
        self.video_id = video_id
        self.quality = quality
        self.final = final
        self.part = final + ".part"
        self.state = "preparing"          # preparing | rendering | done | error | cancelled
        self.percent = 0.0
        self.seconds = 0.0                # output seconds written by the streamable (final) step
        self.duration = 0.0
        self.streamable = False
        self.error: Optional[str] = None
        self.http_status = 500
        self.ctl = RenderControl()
        self.interest = time.monotonic()
        self.finished_at = 0.0
        self._last_logged = 0

    def touch(self):
        self.interest = time.monotonic()

    @property
    def finished(self) -> bool:
        return self.state in ("done", "error", "cancelled")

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
        out = {
            "status": self.state,
            "percent": 100.0 if self.state == "done" else self.percent,
            "rendered_seconds": self.duration if self.state == "done" else round(self.seconds, 1),
            "duration": self.duration,
            "streamable": self.streamable and self.state == "rendering",
        }
        if self.state == "preparing" and cache_percent is not None:
            out["cache_percent"] = cache_percent
        if self.error:
            out["message"] = self.error
        return out


def get_job(key: str) -> Optional[PreviewJob]:
    with _lock:
        return _jobs.get(key)


def start_job(key: str, video_id: str, quality: str, final: str,
              work: Callable[[PreviewJob], None]) -> PreviewJob:
    """Return the live job for `key`, starting it (in a daemon thread) if there is none.

    `work(job)` does the actual download + render into `job.part` and raises
    on failure; the job finalizes (rename / error state / cleanup) itself.
    """
    with _lock:
        job = _jobs.get(key)
        if job is not None and not (job.finished and job.state != "done"):
            job.touch()
            return job
        job = PreviewJob(key, video_id, quality, final)
        _jobs[key] = job
    threading.Thread(target=_run, args=(job, work), daemon=True,
                     name=f"preview-{key}").start()
    return job


def _run(job: PreviewJob, work: Callable[[PreviewJob], None]):
    stop = threading.Event()

    def watchdog():
        while not stop.wait(1.0):
            if time.monotonic() - job.interest > INTEREST_TTL:
                log.info("preview %s %s: abandoned, cancelling render", job.video_id, job.quality)
                job.ctl.cancel()
                return

    threading.Thread(target=watchdog, daemon=True, name=f"watch-{job.key}").start()
    try:
        work(job)
        if job.ctl.cancelled.is_set():
            raise RenderCancelled()
        os.replace(job.part, job.final)          # atomic publish
        job.state = "done"
        job.percent = 100.0
        log.info("preview %s %s: render complete", job.video_id, job.quality)
    except RenderCancelled:
        job.state = "cancelled"
        job.error = "Preview render was cancelled."
    except Exception as e:
        job.state = "error"
        job.error = getattr(e, "detail", None) or str(e)
        job.http_status = getattr(e, "status_code", 500)
        log.warning("preview %s %s: render failed: %s", job.video_id, job.quality, job.error)
    finally:
        stop.set()
        job.finished_at = time.monotonic()
        if job.state != "done":
            try:
                os.remove(job.part)
            except OSError:
                pass
        with _lock:
            # Done jobs are derivable from the file; failed ones stay briefly so pollers see why.
            if job.state == "done" and _jobs.get(job.key) is job:
                del _jobs[job.key]
            for k, j in list(_jobs.items()):
                if j.finished and j.state != "done" and time.monotonic() - j.finished_at > ERROR_KEEP:
                    del _jobs[k]


def cancel_matching(pred: Callable[[PreviewJob], bool]) -> int:
    with _lock:
        victims = [j for j in _jobs.values() if not j.finished and pred(j)]
    for j in victims:
        j.ctl.cancel()
    return len(victims)


def cancel_all() -> int:
    return cancel_matching(lambda j: True)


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
            job.touch()
            if f is None:
                try:
                    f = open(job.part, "rb")
                except FileNotFoundError:
                    if job.finished:
                        try:
                            f = open(job.final, "rb")   # renamed between checks
                        except FileNotFoundError:
                            return
                    else:
                        time.sleep(0.1)
                        continue
            ended = job.finished          # sampled BEFORE the read, so the final bytes are not missed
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
