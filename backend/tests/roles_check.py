"""
Roles (docs/plan.md 20): admin, editor, listener. The server refuses what a role may not do, whatever the page shows.

Starts its own server on a throwaway folder; your library and server are not touched.
Usage: python backend/tests/roles_check.py
"""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

import httpx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


STORED = os.path.join(ROOT, "tests", "role_routes.json")


def route_roles() -> dict:
    """Every route with the least role it needs ("open": also without signing in), as app.py decides it."""
    sys.path.insert(0, ROOT)
    from ametone import app as a
    out = {}
    for path, ops in a.app.openapi()["paths"].items():
        sample = path.replace("{", "").replace("}", "")
        free = sample in ("/", "/sw.js", "/config") or sample.startswith(a._PUBLIC_PREFIXES)
        for method in (m.upper() for m in ops):
            out[f"{method} {path}"] = "open" if free else a.need(method, sample)
    return dict(sorted(out.items()))


def check_routes(update: bool) -> None:
    """docs/spec/roles.md (ROL-05): a new route, or one whose role changed, is decided on purpose."""
    now = route_roles()
    if update:
        with open(STORED, "w", encoding="utf-8") as f:
            json.dump(now, f, indent=1)
            f.write("\n")
    with open(STORED, encoding="utf-8") as f:
        was = json.load(f)
    off = sorted(k for k in {*now, *was} if now.get(k) != was.get(k))
    check("every route has the role written down for it (tests/role_routes.json)", not off,
          "; ".join(f"{k}: {was.get(k, 'new')} -> {now.get(k, 'gone')}" for k in off) + ". Update docs/spec/roles.md, then run with --update")


def main() -> int:
    check_routes("--update" in sys.argv)
    tmp = tempfile.mkdtemp(prefix="ametone-roles-")
    lib, cache = os.path.join(tmp, "music"), os.path.join(tmp, "cache")
    os.makedirs(os.path.join(lib, ".ametone"))
    # An account saved before roles: "member" must act as an editor.
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    env = {**os.environ, "SAVE_DIRECTORY": lib, "CACHE_DIRECTORY": cache, "AMETONE_SETUP_CODE": "TEST2345", "AMETONE_NO_DEFAULT_PLUGINS": "1"}
    srv = subprocess.Popen([sys.executable, "-m", "uvicorn", "ametone.app:app", "--app-dir", ROOT, "--port", str(port)],
                           env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    c = httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=30)
    try:
        for _ in range(60):
            try:
                c.get("/config", timeout=1)
                break
            except httpx.HTTPError:
                time.sleep(0.5)
        r = c.post("/auth/setup", json={"name": "owner", "password": "owner-pass-1", "app": True, "code": "TEST-2345"})
        admin = {"authorization": f"Bearer {r.json()['token']}"}
        r = c.post("/auth/users", json={"name": "lisa", "password": "lisa-pass-1"}, headers=admin)
        check("a new account is a listener by default", r.json().get("role") == "listener", r.text)
        c.post("/auth/users", json={"name": "eddie", "password": "eddie-pass-1", "role": "editor"}, headers=admin)
        r = c.post("/auth/users", json={"name": "old", "password": "old-pass-12", "role": "member"}, headers=admin)
        check("the old role name 'member' is an editor", r.json().get("role") == "editor", r.text)
        r = c.post("/auth/users", json={"name": "bad", "password": "bad-pass-12", "role": "owner"}, headers=admin)
        check("an unknown role is refused", r.status_code == 400, r.status_code)

        def who(name, pw):
            t = c.post("/auth/login", json={"name": name, "password": pw, "app": True}).json()["token"]
            return {"authorization": f"Bearer {t}"}
        lisa, eddie = who("lisa", "lisa-pass-1"), who("eddie", "eddie-pass-1")
        edits = [("PATCH", "/library/1", {"json": {"title": "x"}}), ("DELETE", "/library/1", {}),
                 ("POST", "/library/1/reprocess", {"json": {}}), ("POST", "/library/1/edit-source", {}),
                 ("POST", "/library/batch-edit", {"json": {}}), ("POST", "/library/import", {"files": {"files": ("a.mp3", b"x")}}),
                 ("POST", "/library/import/check", {"json": {}}), ("POST", "/library/upload", {"data": {"meta": "{}"}}),
                 ("POST", "/save", {}), ("POST", "/upload", {"files": {"file": ("a.mp3", b"x")}}),
                 ("GET", "/info?url=x", {}), ("GET", "/search?url=x", {}), ("GET", "/source-search?q=x", {}),
                 ("GET", "/preview/info?url=x", {}), ("PUT", "/facets/artist/X/cover", {"json": {}}),
                 ("DELETE", "/facets/artist/X/cover", {})]
        refused = [(m, p) for m, p, kw in edits if c.request(m, p, headers=lisa, **kw).status_code != 403]
        check("a listener is refused every library change and import", not refused, refused)
        through = [(m, p) for m, p, kw in edits if c.request(m, p, headers=eddie, **kw).status_code == 403]
        check("an editor gets through every one", not through, through)
        r = c.post("/playlists", json={"name": "Mine"}, headers=lisa)
        check("a listener keeps their own playlists", r.status_code == 200, r.status_code)
        check("a listener has pins", c.put("/pins", json={"pins": []}, headers=lisa).status_code == 200)
        check("a listener can list the library", c.get("/library", headers=lisa).status_code == 200)
        check("an editor cannot empty the Trash", c.post("/library/trash/empty", headers=eddie).status_code == 403)
        check("an editor cannot delete from the Trash for good", c.delete("/library/trash/x", headers=eddie).status_code == 403)
        # A page at another address (the Android app) can read why it was refused; without the header its WebView hides
        # the answer, and the page took the server for away (2026-12-12).
        app = {"origin": "http://localhost"}
        no = [c.patch("/settings", json={}, headers={**eddie, **app}), c.post("/library/rebuild", headers={**eddie, **app}),
              c.get("/library", headers=app)]
        check("the app can read a refusal", [r.status_code for r in no] == [403, 403, 401]
              and all(r.headers.get("access-control-allow-origin") == "*" for r in no), [(r.status_code, dict(r.headers)) for r in no])
        check("an editor may restore", c.post("/library/trash/x/restore", headers=eddie).status_code != 403)
        check("a listener may not restore", c.post("/library/trash/x/restore", headers=lisa).status_code == 403)
        check("an editor cannot change settings", c.patch("/settings", json={}, headers=eddie).status_code == 403)
        check("an editor cannot add users", c.post("/auth/users", json={"name": "zed", "password": "zed-pass-123"}, headers=eddie).status_code == 403)
        uid = next(u["id"] for u in c.get("/auth/users", headers=admin).json()["users"] if u["name"] == "lisa")
        c.patch(f"/auth/users/{uid}", json={"role": "editor"}, headers=admin)
        check("an admin makes a listener an editor, at once", c.delete("/facets/artist/X/cover", headers=lisa).status_code != 403)
        # Shared playback is per account: eddie's devices never see or take over the admin's.
        c.post("/playback/take", json={"device": "admin-phone", "version": 0}, headers=admin)
        c.post("/playback/started", json={"device": "admin-phone", "playing": True, "track_id": "t1"}, headers=admin)
        r = c.post("/playback/take", json={"device": "eddie-laptop", "version": 0}, headers=eddie)
        check("another account's playback is its own (no stale-version refusal)", r.status_code == 200, r.status_code)
        devs = [d["id"] for d in r.json().get("devices", [])]
        check("another account sees none of the admin's devices", "admin-phone" not in devs, devs)
        check("nor what the admin plays", r.json().get("track_id") is None, r.json().get("track_id"))
        r = c.post("/shares", json={"kind": "playlist", "ref": "../../../../etc/x", "duration": "24h"}, headers=lisa)
        check("a playlist link must name one of your playlists", r.status_code == 404, r.status_code)
        adm_pl = c.post("/playlists", json={"name": "Admin's"}, headers=admin).json()["id"]
        r = c.post("/shares", json={"kind": "playlist", "ref": adm_pl, "duration": "24h"}, headers=lisa)
        check("not another account's playlist", r.status_code == 404, r.status_code)
        check("nor its cover", c.get(f"/playlists/{adm_pl}/cover", headers=lisa).status_code == 404)
        sh = c.post("/shares", json={"kind": "favorites", "ref": "", "title": "Lisa's", "duration": "24h"}, headers=lisa)
        token = sh.json().get("token")
        check("a listener's link works for guests", token and c.get(f"/share/{token}/api/info").status_code == 200, sh.text[:200])
        c.delete(f"/auth/users/{uid}", headers=admin)
        check("removing the account ends its links at once", c.get(f"/share/{token}/api/info").status_code in (404, 410))
        check("and they are gone from the server", all(x["token"] != token for x in c.get("/shares", headers=admin).json().get("shares", [])))
    finally:
        srv.terminate(); srv.wait(10)
    print(f"\n{sum(results)}/{len(results)} passed")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
