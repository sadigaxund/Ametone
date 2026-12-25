# Writing a Plugin

A source plugin teaches Ametone where links and search come from. It is a Python package with one class; Ametone keeps
all the screens, so a plugin ships no UI. The worked example is
[ametone-archive](https://github.com/sadigaxund/ametone-archive) (the Internet Archive plugin): one file, no
dependencies, about 230 lines.

## The Package

Register the class under the entry point group `ametone.sources` in `pyproject.toml`:

```toml
[project]
name = "ametone-example"
version = "1.0.0"
dependencies = []

[project.entry-points."ametone.sources"]
example = "ametone_example:Source"
```

## The Class

Ametone makes one instance, without arguments.

```python
class Source:
    api = 1                       # the plugin API this was written for (Ametone's sources.API)
    id = "example"                # short and stable; one plugin per id
    name = "Example"              # shown on the source's chip in Import
    hint = "Link or search terms" # the link box's placeholder

    def item_id(self, url):
        """None: not one of our links. ValueError: ours, but broken. Else the item's id: [A-Za-z0-9_-]{1,64}, stable
        and unique among all sources (it names cache files and is part of a track's identity), so prefix it
        ("ex-1234"). From the address alone, no request: Import also asks it which source a link belongs to."""

    def info(self, url) -> dict:
        """title, author, duration (seconds), thumbnail (URL), upload_date (YYYYMMDD), view_count, artist_ref.
        Optional: artists (a list, each name whole: Ametone never splits author at commas), album, track (its
        number on the album)."""

    def fetch(self, url, dest_dir, item_id, progress) -> str:
        """Download the best audio to dest_dir/<item_id>.<ext>, calling progress(0-100); return the path. An error
        with an attribute `not_found = True` says no source has this item: an import of several does not try it
        again."""

    # Optional:
    def search(self, query, limit) -> list:
        """[{id, url, title, author, duration, thumbnail}]: enables the Search box for this source."""

    def items(self, url) -> list | None:
        """The tracks of a link to several (an album, a playlist, a show), in the shape of search results: Import
        lists them to pick from, like a search. None: not one of your links, or it names one track (it then opens as
        one). ValueError: yours, but you refuse it; another plugin for the same site is asked next. With an attribute
        `missing = True` on the error, Import says that the list is private or does not exist. A list you can give
        only in part: a subclass of list with an attribute `total`, and Import says how many there are. At most 500
        are shown."""

    def is_list(self, url) -> bool | None:
        """Whether the link names several tracks, from its address alone (no request): True keeps Import's search with
        loading rows while items() answers, False opens the editor at once. None: not one of your links, or the
        address does not tell."""

    def cover(self, url) -> bytes | None:
        """The item's picture (any image format), used when a track is saved without a cover of its own."""

    def artist_image(self, ref) -> bytes | None:
        """A picture of the artist (ref: info()'s artist_ref), for Browse."""

    def friendly_error(self, exc) -> str | None:
        """One plain sentence for a failure of yours (shown to the user), or None."""
```

Errors you raise reach the user through `friendly_error`; anything else shows as a general failure. Ametone checks
every id with its own rule before it names a file with it.

## Trying It

Install it into the server's environment from your checkout (`pip install -e .` in the same Python), or add it in
Settings › Plugins with its Git address. Settings › Plugins lists it with its version, and Import shows its chip.

## Releasing

Ametone pins what it installs: a package name to the installed version, a GitHub repository to its newest release tag.
Make a GitHub release (or a version tag such as `v1.2.0`), or publish to PyPI, and every server that has the plugin
shows the new version in Settings › Plugins with What's New (the release notes) and an Update button. Raise the
version in `pyproject.toml` with each release.

Keep your plugin's licence and the rights to what it fetches in order: a plugin fetches on behalf of whoever runs it.
The Internet Archive plugin, for example, offers only items with a Creative Commons licence or a public-domain mark.
