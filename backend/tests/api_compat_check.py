"""
The API stays usable by older clients (SRV-34): the live outline (every route and method, its parameters and form
fields and which are required, and the keys of /config) is compared with api_snapshot.json.

- Same outline: pass.
- Only additions (a new route, field or optional parameter, a parameter no longer required): fail until the snapshot
  is rewritten in the same commit (`--update`), so the snapshot always shows today's API.
- Something removed or renamed, or a parameter made required: breaking. Fails, and `--update` refuses, unless
  `api.API` was raised above the snapshot's. A changed meaning (a field now saying something else) is breaking too;
  this check cannot see it, so raise `api.API` by hand (AGENTS.md).

Usage: python backend/tests/api_compat_check.py [--update]   (project venv or /usr/bin/python3 with the deps)
A release step (docs/plan.md, Release).
"""
import json
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
SNAPSHOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "api_snapshot.json")
TMP = tempfile.mkdtemp(prefix="ametone-api-")
os.environ["SAVE_DIRECTORY"] = os.path.join(TMP, "music")
os.environ["CACHE_DIRECTORY"] = os.path.join(TMP, "cache")
os.environ["AMETONE_AUTH"] = "off"
os.environ["AMETONE_NO_DEFAULT_PLUGINS"] = "1"
os.environ["AMETONE_NO_PLUGIN_UPDATE"] = "1"
os.makedirs(os.environ["SAVE_DIRECTORY"], exist_ok=True)


def outline() -> dict:
    from fastapi.testclient import TestClient
    from ametone import api
    from ametone.app import app
    schema = app.openapi()
    comps = schema.get("components", {}).get("schemas", {})

    def fields(body: dict) -> dict:
        """Form or JSON model fields of a request body: {name: required}. A free `dict` body has none."""
        out = {}
        for media in (body or {}).get("content", {}).values():
            ref = media.get("schema", {}).get("$ref", "")
            model = comps.get(ref.rsplit("/", 1)[-1], {}) if ref else media.get("schema", {})
            need = set(model.get("required", []))
            for name in model.get("properties", {}):
                out[f"body:{name}"] = name in need
        return out

    routes = {}
    for path, ops in schema["paths"].items():
        for method, op in ops.items():
            p = {f'{x["in"]}:{x["name"]}': bool(x.get("required")) for x in op.get("parameters", [])}
            p.update(fields(op.get("requestBody")))
            routes[f"{method.upper()} {path}"] = dict(sorted(p.items()))
    with TestClient(app, headers={"host": "localhost"}) as c:
        config = sorted(c.get("/config").json().keys())
    return {"api": api.API, "routes": dict(sorted(routes.items())), "config": config}


def breaking(old: dict, new: dict) -> list:
    out = []
    for r, params in old["routes"].items():
        if r not in new["routes"]:
            out.append(f"route gone: {r}")
            continue
        now = new["routes"][r]
        for name, req in params.items():
            if name not in now:
                out.append(f"{r}: {name} gone")
            elif now[name] and not req:
                out.append(f"{r}: {name} now required")
        for name, req in now.items():
            if name not in params and req:
                out.append(f"{r}: new required {name}")
    out += [f"/config: {k} gone" for k in old["config"] if k not in new["config"]]
    return out


def main() -> int:
    new = outline()
    if not os.path.exists(SNAPSHOT):
        old = None
    else:
        with open(SNAPSHOT) as fh:
            old = json.load(fh)
    update = "--update" in sys.argv
    if old is not None:
        broken = breaking(old, new)
        if broken and new["api"] <= old["api"]:
            print("FAIL breaking changes for older clients, and api.API was not raised:")
            for b in broken:
                print("  - " + b)
            print("Keep the old route or field beside the new one, or raise api.API (and the clients' ranges).")
            return 1
        if old != new and not update:
            print("FAIL the API changed (additions only): rewrite the snapshot in this commit:")
            print("  python backend/tests/api_compat_check.py --update")
            return 1
    if update or old is None:
        with open(SNAPSHOT, "w") as fh:
            json.dump(new, fh, indent=1, sort_keys=True)
            fh.write("\n")
        print(f"snapshot written: {len(new['routes'])} routes, {len(new['config'])} /config keys, api {new['api']}")
        return 0
    print(f"PASS {len(new['routes'])} routes and /config match the snapshot (api {new['api']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
