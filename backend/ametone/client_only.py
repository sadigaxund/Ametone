"""A server that uses another server's library serves only its own web page (SRV-41). Apps, other addresses and other
servers are told so before anyone types a password."""
from urllib.parse import urlparse

from . import __version__, api, settings
from .instance import server_id

SAYS = "This is an Ametone client, not a server."


def _host(address: str) -> str:
    return (urlparse(address).netloc or "").lower()


def from_own_page(request) -> bool:
    """Does the request come from this server's own page? Sec-Fetch-Site on https and on this machine, else Origin or
    Referer. Apps and other servers send none of these."""
    h = request.headers
    if h.get("authorization", "").lower().startswith("bearer "):
        return False
    site = h.get("sec-fetch-site")
    if site:
        return site in ("same-origin", "none")
    page = h.get("origin") or h.get("referer") or ""
    own = {h.get("host", "").lower(), h.get("x-forwarded-host", "").lower(), _host(settings.get_text("public_url") or "")} - {""}
    return _host(page) in own


def config() -> dict:
    """What everyone else reads at /config."""
    return {"version": __version__, "api": api.API, "features": [], "server_id": server_id(), "client": True, "auth": {"enabled": False, "user": None}}
