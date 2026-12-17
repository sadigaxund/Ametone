"""Plugins named in AMETONE_PLUGINS: which name a version, the release picked here for those that do not, and which
changed since the last good build."""
import re

_TAG_OR_COMMIT = re.compile(r"/archive/(refs/tags/[^/]+|[0-9a-fA-F]{7,40})\.zip$|\.git@[^/@]+$|/tarball/[^/]+$")


def norm(n: str) -> str:
    return re.sub(r"[-_.]+", "-", n).lower()


def fixed(spec: str) -> bool:
    """The spec names one version: `name==1.2`, a tag or commit zip, or a Git address with a ref."""
    s = spec.strip()
    if "@" in s.split("://", 1)[0] or " @ " in s:
        return bool(_TAG_OR_COMMIT.search(s.split("@", 1)[1].strip()))
    return "==" in s


def effective(env: dict, st: dict) -> dict:
    """The env specs, each without a version replaced by the release picked here while its env spec is unchanged."""
    picks = st.get("env_picks", {})
    out = {}
    for name, spec in env.items():
        p = picks.get(norm(name))
        out[name] = p["spec"] if p and p.get("env") == spec and not fixed(spec) else spec
    return out


def pick(st: dict, name: str, env_spec: str, spec: str) -> None:
    st.setdefault("env_picks", {})[norm(name)] = {"env": env_spec, "spec": spec}


def changed(env: dict, st: dict) -> list:
    """Names whose env spec names a version other than the one last built."""
    if "env_built" not in st:
        return []
    was = st["env_built"]
    return [n for n, s in env.items() if fixed(s) and n in was and was[n] != s]
