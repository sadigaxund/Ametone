# Plugins

Ametone imports audio files by itself and fetches nothing from the internet. Links and search come from source plugins:
small Python packages the server installs. Each appears in Import as a source, with its own search where it has one.

A tap on a search result opens it in Import's editor. To bring in several at once, long-press a result (right-click on a
computer) and choose **Select**, tick the others, then open **Actions** and choose **Add**, **Review** or **Review Later**
(they wait in Unresolved). A result already in the library is left as it is. A pasted link to an album, a playlist or a
concert lists its tracks the same way, when its plugin can (both plugins below do). When only the first tracks of a long
list are there, a message says so.

The **Internet Archive** plugin (`ametone-archive`) comes with Ametone: openly licensed and public-domain music from
archive.org, searched and imported with its details and cover. Remove it in Settings › Plugins if you do not want it
(`AMETONE_NO_DEFAULT_PLUGINS=1` keeps it out from the start).

## Plugins

| Plugin | What it brings | Add it with |
|---|---|---|
| Internet Archive | Openly licensed and public-domain music from archive.org: Creative Commons or a public-domain mark only. Comes with Ametone. | `https://github.com/sadigaxund/ametone-archive` |
| Live Music Archive | Concert recordings from archive.org's Live Music Archive, by bands that allow taping and non-commercial trading of their shows. They carry no formal licence: shared by the bands' permission, for personal listening. Stream-only shows are left out. | `https://github.com/sadigaxund/ametone-livemusic` |

## Adding One

Settings › Plugins › **Add Plugin** takes a package name (from PyPI), a Git address or a zip link. It is installed
into the cache folder. A server's first plugin loads at once; later changes (another plugin, an update, a removal) take
effect at the next start: **Restart Now** in Settings › Plugins. Music that is
playing goes on.

Or list them in the server's environment, separated by spaces (not commas), installed at every start when missing:

```yaml
    environment:
      AMETONE_PLUGINS: "https://github.com/sadigaxund/ametone-archive https://github.com/sadigaxund/ametone-livemusic"
```

A plugin is code that runs on your server with its permissions: add only ones you trust. Installs are allowed to
admins, and from other devices only with `AMETONE_ALLOW_PLUGIN_INSTALL=1` until an admin exists.

## Updates

Plugins never update by themselves. Every 12 hours the server looks for newer releases (GitHub releases or version
tags, or PyPI), and Settings › Plugins shows the new version with What's New and an **Update** button.
`AMETONE_NO_PLUGIN_UPDATE=1` stops the looking.

A plugin listed in `AMETONE_PLUGINS` without a version (a package name or a repo's address) gets the same **Update**
button, and the server keeps the release you picked through restarts. One listed with a version stays on it, and
Settings says so: a package as `name==1.2.0`, a repo as a release's zip
(`https://github.com/<owner>/<repo>/archive/refs/tags/v1.2.0.zip`). Change the version there and restart: the server
installs it, then restarts once more by itself to use it.

To write your own: [Writing a Plugin](writing-a-plugin.md).
