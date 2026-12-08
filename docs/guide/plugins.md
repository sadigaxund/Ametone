# Plugins

Ametone imports audio files by itself and fetches nothing from the internet. Links and search come from source plugins:
small Python packages the server installs. Each appears in Import as a source, with its own search where it has one.

The **Internet Archive** plugin (`ametone-archive`) comes with Ametone: openly licensed and public-domain music from
archive.org, searched and imported with its details and cover. Remove it in Settings › Plugins if you do not want it
(`AMETONE_NO_DEFAULT_PLUGINS=1` keeps it out from the start).

## Adding One

Settings › Plugins › **Add Plugin** takes a package name (from PyPI), a Git address or a zip link. It is installed
into the cache folder. A server's first plugin loads at once; later changes (another plugin, an update, a removal) take
effect at the next start: **Restart Now** in Settings › Plugins.

Or list them in the server's environment, installed at every start when missing:

```yaml
    environment:
      AMETONE_PLUGINS: "https://github.com/sadigaxund/ametone-archive"
```

A plugin is code that runs on your server with its permissions: add only ones you trust. Installs are allowed to
admins, and from other devices only with `AMETONE_ALLOW_PLUGIN_INSTALL=1` until an admin exists.

## Updates

Plugins never update by themselves. Every 12 hours the server looks for newer releases (GitHub releases or version
tags, or PyPI), and Settings › Plugins shows the new version with What's New and an **Update** button.
`AMETONE_NO_PLUGIN_UPDATE=1` stops the looking.

To write your own: [Writing a Plugin](writing-a-plugin.md).
