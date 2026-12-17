"""Newer plugin releases are looked up, shown, and installed only by Update. The web lookups are canned answers.

Usage: python backend/tests/plugin_updates_check.py"""
import os
import sys
import tempfile
import urllib.error

os.environ["CACHE_DIRECTORY"] = tempfile.mkdtemp(prefix="plugcheck-")  # never the real cache
os.environ.pop("SAVE_DIRECTORY", None)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from ametone import plugin_updates as pu, plugins  # noqa: E402

results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  ({detail})"))


# version order
check("1.10.0 is newer than 1.9.2", pu.newer("1.10.0", "1.9.2"))
check("the same version is not newer", not pu.newer("1.2.0", "1.2.0"))
check("a release is newer than its release candidate", pu.newer("1.2.0", "1.2.0rc1"))
check("a release candidate is not newer than the release", not pu.newer("1.2.0rc1", "1.2.0"))
check("a leading v is ignored", pu.newer("v2.0.0", "1.9"))
check("nothing known is never newer", not pu.newer("", "1.0") and not pu.newer("1.0", ""))

# where each kind of plugin is looked up
calls = []
answers = {}


def fake_get(url):
    calls.append(url)
    a = answers.get(url)
    if isinstance(a, Exception):
        raise a
    if a is None:
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
    return a


pu._get_json = fake_get
gh = "ametone-archive @ https://github.com/someone/ametone-archive/archive/774fd86.zip"
answers["https://api.github.com/repos/someone/ametone-archive/tags?per_page=100"] = [{"name": "v1.2.0"}, {"name": "v1.10.0"}, {"name": "nightly"}, {"name": "v1.9.0"}]
r = pu.look_up("ametone-archive", gh, "1.2.0")
check("GitHub without releases: the highest version tag", r.get("latest") == "1.10.0", r)
check("... installed from that tag's zip", r.get("spec") == "ametone-archive @ https://github.com/someone/ametone-archive/archive/refs/tags/v1.10.0.zip", r)
check("... notes are the compare page", r.get("url", "").endswith("/compare/v1.2.0...v1.10.0"), r)
answers["https://api.github.com/repos/someone/ametone-archive/releases/latest"] = {"tag_name": "v2.0.0", "html_url": "https://github.com/someone/ametone-archive/releases/tag/v2.0.0"}
r = pu.look_up("ametone-archive", gh, "1.2.0")
check("GitHub with a release: the latest release and its page", r.get("latest") == "2.0.0" and r.get("url", "").endswith("/releases/tag/v2.0.0"), r)
answers["https://api.github.com/repos/someone/ametone-archive/releases/latest"] = {"tag_name": "v2.0.0; rm -rf", "html_url": ""}
check("a tag with odd characters is not used", pu.look_up("ametone-archive", gh, "1.2.0") == {})
answers["https://pypi.org/pypi/some-source/json"] = {"info": {"version": "3.1.0", "project_urls": {"Changelog": "https://example.org/changes"}}}
r = pu.look_up("some-source", "some-source==3.0.0", "3.0.0")
check("PyPI: newest version, pinned spec, changelog link", r == {"latest": "3.1.0", "url": "https://example.org/changes", "spec": "some-source==3.1.0"}, r)
answers["https://pypi.org/pypi/plain/json"] = {"info": {"version": "1.0.1", "project_urls": {"Changelog": "javascript:alert(1)"}}}
r = pu.look_up("plain", "plain", "1.0.0")
check("PyPI: a link that is not https falls back to the PyPI page", r.get("url") == "https://pypi.org/project/plain/1.0.1/", r)
calls.clear()
check("other hosts are not looked up", pu.look_up("x", "x @ https://gitlab.com/a/x/-/archive/main.zip", "") == {} and not calls)

# a check fills what Settings shows; a failing lookup leaves that row without an update
answers["https://pypi.org/pypi/broken/json"] = OSError("no network")
pu.check({"some-source": "some-source==3.0.0", "broken": "broken"}, {"some-source": "3.0.0"})
check("found: the newer release", pu.found("some_source").get("latest") == "3.1.0", pu.found("some-source"))
check("found: a failed lookup has only its error", "error" in pu.found("broken") and "latest" not in pu.found("broken"))
check("checked_at is set", pu.checked_at() > 0)

# plugins.py: pins and Update
plugins.init(tempfile.mkdtemp(prefix="plug-"))
check("a bare name with nothing built stays as typed", plugins._pinned("nothing-here", "nothing-here") == "nothing-here")
plugins._built_version = lambda n: "1.4.2"
check("a bare name is pinned to what was installed", plugins._pinned("pkg", "pkg") == "pkg==1.4.2")
check("a link is left as it is", plugins._pinned("pkg", "pkg @ https://github.com/a/pkg/archive/refs/tags/v1.zip").startswith("pkg @"))
st = plugins.state()
st["specs"] = {"some-source": "some-source==3.0.0"}
plugins.save_state(st)
try:
    plugins.update("not-added")
    check("Update refuses a plugin not added here", False)
except ValueError:
    check("Update refuses a plugin not added here", True)
os.environ["AMETONE_PLUGINS"] = "env-fixed==1.0.0"
try:
    plugins.update("env-fixed")
    check("Update on a plugin whose version is set in AMETONE_PLUGINS says where to change it", False)
except ValueError as e:
    check("Update on a plugin whose version is set in AMETONE_PLUGINS says where to change it", "AMETONE_PLUGINS" in str(e), str(e))
del os.environ["AMETONE_PLUGINS"]

# AMETONE_PLUGINS: which specs name a version
from ametone import plugin_env as pe  # noqa: E402
check("a bare name has no version", not pe.fixed("pkg"))
check("name==1.2 has one", pe.fixed("pkg==1.2"))
check("a repo's default branch has none", not pe.fixed("pkg @ https://github.com/a/pkg/archive/HEAD.zip"))
check("a tag zip has one", pe.fixed("pkg @ https://github.com/a/pkg/archive/refs/tags/v1.2.zip"))
check("a commit zip has one", pe.fixed("pkg @ https://github.com/a/pkg/archive/0e67945680df8e32626e138ed5650c11f8b5926f.zip"))
check("name==1.2 is read from AMETONE_PLUGINS", plugins.parse("pkg==1.2") == ("pkg", "pkg==1.2"))
check("a Git address with a ref has one", pe.fixed("pkg @ git+https://github.com/a/pkg.git@v1.2"))
built = []
plugins._build = lambda specs, quiet=False, fresh=False: built.append(list(specs))
pu.check_soon = lambda *a, **k: None
check("Update starts a build", plugins.update("some-source"))
for _ in range(100):
    if plugins.job["state"] != "running":
        break
    import time
    time.sleep(0.02)
check("... with the newer pin", built and built[-1] == ["some-source==3.1.0"], built)
check("... and remembers it", plugins.state()["specs"]["some-source"] == "some-source==3.1.0", plugins.state())
check("nothing installs at start: the update_on_start setting is gone", "update_on_start" not in plugins.state())


def wait():
    import time
    for _ in range(100):
        if plugins.job["state"] != "running":
            return
        time.sleep(0.02)


# AMETONE_PLUGINS without a version: Update picks a release, kept through later builds
pu._found["env-plain"] = {"latest": "2.0.0", "spec": "env-plain==2.0.0"}
os.environ["AMETONE_PLUGINS"] = "env-plain"
check("Update on a plugin from AMETONE_PLUGINS without a version starts a build", plugins.update("env-plain"))
wait()
check("... with the newer pin", built[-1] == ["some-source==3.1.0", "env-plain==2.0.0"], built[-1])
check("... remembered as the pick for that env spec", plugins.state()["env_picks"]["env-plain"] == {"env": "env-plain", "spec": "env-plain==2.0.0"}, plugins.state())
check("... and used by every later build", sorted(plugins._all_specs(plugins.state())) == ["env-plain==2.0.0", "some-source==3.1.0"])
os.environ["AMETONE_PLUGINS"] = "env-plain==1.5.0"
check("a version set in AMETONE_PLUGINS wins over the pick", "env-plain==1.5.0" in plugins._all_specs(plugins.state()))

# a version changed in AMETONE_PLUGINS is installed at the next start
os.environ["AMETONE_NO_DEFAULT_PLUGINS"] = "1"
restarts = []
plugins.restart = lambda delay=0.5: restarts.append(1)
plugins.installed = lambda: [{"package": "some-source", "version": "3.1.0"}, {"package": "env-plain", "version": "2.0.0"}]
st = plugins.state()
st["env_built"] = {"env-plain": "env-plain==1.0.0"}
plugins.save_state(st)
plugins.startup()
wait()
check("start: a changed version is built", built[-1] == ["some-source==3.1.0", "env-plain==1.5.0"], built[-1])
check("... remembered as built", plugins.state()["env_built"] == {"env-plain": "env-plain==1.5.0"}, plugins.state())
check("... and the server restarts once to use it", restarts == [1], restarts)
n = len(built)
plugins.startup()
wait()
check("the next start builds nothing", len(built) == n and restarts == [1], built)
del os.environ["AMETONE_PLUGINS"]

os.environ["AMETONE_NO_PLUGIN_UPDATE"] = "1"
check("AMETONE_NO_PLUGIN_UPDATE turns the check off", pu.off())

print(f"{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
