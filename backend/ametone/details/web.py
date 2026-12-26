"""One queue per source, each worked at the source's own speed, all side by side. A failed request goes back into the queue
and is tried three times; a source that keeps failing rests, and is left out of the run after three rests."""
import heapq
import itertools
import json
import logging
import os
import threading
import time
from urllib.parse import urlencode, urlsplit

import httpx

from .. import __version__

TIMEOUT_S = 15
MAX_BYTES = 12_000_000
TRIES = 3
RETRY_S = (10, 60)          # before the 2nd and 3rd try of several songs
RETRY_NOW_S = (1.5, 3)      # the same while someone waits in the window
BUSY_TRIES = 6              # "busy, come back in a second" is no failure until it was said this often in a row
BUSY_TRIES_NOW = 15         # the same while someone waits: asked again as soon as the source allows, not later each time
FAILS_TO_REST, REST_S, RESTS = 5, 120, 3
AGENT = f"Ametone/{__version__} (https://github.com/sadigaxund/Ametone)"  # the app's own page, never the user's
if os.environ.get("LOG_LEVEL", "").upper() != "DEBUG":
    logging.getLogger("httpx").setLevel(logging.WARNING)  # its request lines would name the songs


class Failed(Exception):
    """The source did not answer (network, server error, still busy)."""


class LeftOut(Failed):
    """The source is left out of this run."""


def _speed() -> float:
    """Tests shorten every wait."""
    return float(os.environ.get("AMETONE_DETAILS_SPEED") or 1)


class Source:
    def __init__(self, name: str, base: str, gap: float, env: str, hosts: tuple = ()):
        self.name, self.gap = name, gap
        self.base = os.environ.get(env) or base
        self.hosts = hosts  # where its answers may redirect to
        self._heap: list = []
        self._seq = itertools.count()
        self._cond = threading.Condition()
        self._thread = None
        self._last = 0.0
        self._fails = self._rests = 0
        self._rest_until = 0.0
        self._client = None
        self._now = False  # the work under way is for someone who waits

    # ---- asking ----

    def get(self, path: str, params: dict | None = None, raw: bool = False, memo: dict | None = None):
        """One answer, JSON or bytes (None: the source does not have it). `memo` keeps a song's answers, so that a
        second try does not ask again for what came the first time."""
        url = self.base + path + ("?" + urlencode(params) if params else "")
        if memo is not None and url in memo:
            return memo[url]
        out = self._ask(url, raw)
        if memo is not None and not raw:
            memo[url] = out
        return out

    def _ask(self, url: str, raw: bool):
        tries = BUSY_TRIES_NOW if self._now else BUSY_TRIES
        for n in range(tries):
            wait = self._last + self.gap * _speed() - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            try:
                status, body, after = self._fetch(url, raw)
            except (httpx.HTTPError, OSError, ValueError) as e:
                raise Failed(f"{self.name}: {type(e).__name__}") from e
            finally:
                self._last = time.monotonic()
            if status == 200:
                try:
                    return body if raw else json.loads(body)
                except ValueError as e:
                    raise Failed(f"{self.name}: unreadable answer") from e
            if status in (400, 404):
                return None
            if status not in (429, 503) or n == tries - 1:
                raise Failed(f"{self.name}: answered {status}")
            time.sleep(min(20.0, max(after, 1.0) + (0 if self._now else n)) * _speed())
        return None

    def _fetch(self, url: str, raw: bool) -> tuple:
        if self._client is None:
            self._client = httpx.Client(timeout=TIMEOUT_S, headers={"User-Agent": AGENT})
        for _ in range(5):
            with self._client.stream("GET", url, headers={"Accept": "*/*" if raw else "application/json"}) as r:
                if r.is_redirect:
                    url = str(r.next_request.url)
                    u = urlsplit(url)
                    if not any(u.hostname == h or (u.hostname or "").endswith("." + h) for h in self.hosts):
                        raise ValueError("sent elsewhere")
                    if u.scheme != "https":
                        url = "https" + url[len(u.scheme):]
                    continue
                body = b""
                for part in r.iter_bytes():
                    body += part
                    if len(body) > MAX_BYTES:
                        raise ValueError("answer too large")
                after = r.headers.get("retry-after") or ""
                return r.status_code, body, float(after) if after.isdigit() else 0.0
        raise ValueError("sent around in circles")

    # ---- the queue ----

    def put(self, work, done, now: bool = False) -> None:
        """`work()` runs on this source's thread, then `done(answer, error)`. `now`: someone waits for it."""
        with self._cond:
            heapq.heappush(self._heap, (0 if now else 1, next(self._seq), 0.0, 1, work, done))
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._run, daemon=True, name=f"details-{self.name}")
                self._thread.start()
            self._cond.notify()

    def _take(self):
        """The next piece of work that may go now, waited for; those of a waiting window first, resting or not."""
        with self._cond:
            while True:
                t = time.monotonic()
                resting = self._rest_until - t
                ready = [w for w in self._heap if w[2] <= t and (w[0] == 0 or resting <= 0)]
                if ready:
                    w = min(ready, key=lambda w: w[:2])
                    self._heap.remove(w)
                    heapq.heapify(self._heap)
                    return w
                waits = [max(w[2] - t, resting if w[0] else 0) for w in self._heap]
                if not self._heap:
                    self._fails = self._rests = 0  # the run is over: the next one starts afresh
                self._cond.wait(min(waits) + 0.01 if waits else None)

    def _run(self) -> None:
        from ..config import log
        while True:
            prio, _, _, tries, work, done = self._take()
            if prio and self._rests >= RESTS:
                done(None, LeftOut(f"{self.name} is left out of this run"))
                continue
            self._now = prio == 0
            try:
                got = work()
            except Failed as e:
                self._count_failure()
                if tries < TRIES:
                    wait = (RETRY_S if prio else RETRY_NOW_S)[tries - 1] * _speed()
                    with self._cond:
                        heapq.heappush(self._heap, (prio, next(self._seq), time.monotonic() + wait, tries + 1, work, done))
                    continue
                log.info("Search Details: %s", e)
                done(None, e)
            except Exception as e:  # an answer in a shape nobody expected must not stop the queue
                log.exception("Search Details: %s gave an answer that could not be read", self.name)
                done(None, e)
            else:
                self._fails = 0
                self._rests = 0
                done(got, None)

    def _count_failure(self) -> None:
        self._fails += 1
        if self._fails >= FAILS_TO_REST or (self._rests and time.monotonic() >= self._rest_until):
            self._fails = 0
            self._rests += 1
            self._rest_until = time.monotonic() + REST_S * _speed()
