"""Limits on guessing passwords and pairing codes (auth.py; owner, 2026-12-07).

Every try is counted before the password is checked, so tries sent in parallel cannot slip past a limit, and a
refused try is answered at once (429 with the seconds to wait) instead of holding a server thread asleep.

- Per address and account: after 3 wrong passwords, each next try waits twice as long (2 s, 4 s, ... up to 15 min).
  A right password clears it.
- Per address: 20 wrong tries in 15 minutes, any accounts, and that address waits out the window.
- Per account, from every address together: after 50 wrong tries in an hour, one try a minute. Someone guessing from
  many addresses gets nowhere, and the owner is slowed, never locked out for good.

The address is the visitor's own: behind a Cloudflare tunnel every request arrives from `cloudflared`, so its
`CF-Connecting-IP` header is used; behind another reverse proxy (Caddy, nginx), the last address in
`X-Forwarded-For` (the one the proxy itself saw; earlier ones are the visitor's word), else `X-Real-IP`. Each only
when the request itself comes from a private address (the tunnel or proxy on this machine or network). From anywhere
else the headers could be made up, and the peer's own address counts.
"""
import ipaddress
import threading
import time
from typing import Optional

_lock = threading.Lock()
_pair: dict = {}  # (address, account) -> [failures, last failure time]
_addr: dict = {}  # address -> [failure times]
_acct: dict = {}  # account -> [failure times]

PAIR_FREE = 3
PAIR_MAX_WAIT = 15 * 60
ADDR_LIMIT, ADDR_WINDOW = 20, 15 * 60
ACCT_LIMIT, ACCT_WINDOW, ACCT_WAIT = 50, 3600, 60


class TooMany(Exception):
    def __init__(self, wait: float):
        self.wait = max(1, int(wait + 0.999))
        super().__init__(f"Too many wrong tries. Try again in {_words(self.wait)}.")


def _words(s: int) -> str:
    return f"{s} seconds" if s < 90 else f"{(s + 59) // 60} minutes"


# Home and machine networks only (Python's is_private also counts reserved ranges such as the documentation ones).
_LOCAL_NETS = [ipaddress.ip_network(n) for n in (
    "127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16", "100.64.0.0/10",  # 100.64: Tailscale
    "::1/128", "fc00::/7", "fe80::/10",
)]


def _private(host: str) -> bool:
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return host in ("localhost", "testclient")
    if ip.version == 6 and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return any(ip in n for n in _LOCAL_NETS)


def client_address(request) -> str:
    """The visitor's address (see the module notes for when the tunnel's header is believed)."""
    peer = request.client.host if request.client else ""
    if not _private(peer):
        return peer or "?"
    xff = (request.headers.get("x-forwarded-for") or "").split(",")[-1]
    for forwarded in (request.headers.get("cf-connecting-ip"), xff, request.headers.get("x-real-ip")):
        try:
            return str(ipaddress.ip_address((forwarded or "").strip()))
        except ValueError:
            continue
    return peer or "?"


def is_local(request) -> bool:
    """The visitor is on this machine or its network: never someone coming in through a tunnel or proxy (a forwarding
    header other than Cloudflare's own, which client_address already follows, means another hop)."""
    if any(request.headers.get(h) for h in ("x-forwarded-for", "x-real-ip", "forwarded")):
        return False
    return _private(client_address(request))


def _recent(times: list, window: float, now: float) -> list:
    return [t for t in times if now - t < window]


def begin(address: str, account: str) -> float:
    """Before checking a password or code: raise TooMany when this try must wait; else the try counts as a failure
    until `succeeded` says otherwise (so parallel tries are counted). Returns this try's mark, for `succeeded`."""
    now = time.time()
    key = (address, account)
    with _lock:
        n, last = _pair.get(key, (0, 0.0))
        if n >= PAIR_FREE:
            wait = min(PAIR_MAX_WAIT, 2 ** (n - PAIR_FREE + 1)) - (now - last)
            if wait > 0:
                raise TooMany(wait)
        addr = _recent(_addr.get(address, []), ADDR_WINDOW, now)
        if len(addr) >= ADDR_LIMIT:
            raise TooMany(ADDR_WINDOW - (now - addr[0]))
        acct = _recent(_acct.get(account, []), ACCT_WINDOW, now)
        if len(acct) >= ACCT_LIMIT and acct and now - acct[-1] < ACCT_WAIT:
            raise TooMany(ACCT_WAIT - (now - acct[-1]))
        _pair[key] = [n + 1, now]
        _addr[address] = addr + [now]
        _acct[account] = acct + [now]
        # Old entries go now and then, so the maps stay small whoever sends tries.
        if len(_addr) > 5000 or len(_acct) > 5000:
            for m, window in ((_addr, ADDR_WINDOW), (_acct, ACCT_WINDOW)):
                for k in [k for k, v in m.items() if not v or now - v[-1] > window]:
                    m.pop(k, None)
    return now


def succeeded(address: str, account: str, mark: float) -> None:
    """The right password or code: this try (`mark`, from `begin`) was not a failure, and this address starts over
    for the account. Only its own mark goes: a wrong try sent meanwhile stays counted."""
    now = time.time()
    with _lock:
        _pair.pop((address, account), None)
        for times in (_addr.get(address, []), _acct.get(account, [])):
            if mark in times:
                times.remove(mark)
        # Old entries go now and then, so the maps stay small.
        if len(_pair) > 5000:
            for k in [k for k, v in _pair.items() if now - v[1] > PAIR_MAX_WAIT]:
                _pair.pop(k, None)


def reset() -> None:
    """Forget every count (tests)."""
    with _lock:
        _pair.clear()
        _addr.clear()
        _acct.clear()


def wait_for(exc: Optional[BaseException]) -> Optional[int]:
    return exc.wait if isinstance(exc, TooMany) else None
