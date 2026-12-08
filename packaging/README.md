# Desktop packages (Linux)

Made by `.github/workflows/desktop.yml` when a release is published, and attached to it:

| File | What it is |
|---|---|
| `ametone-desktop-<version>-linux-x64.tar.gz` | The app folder (`build-desktop.sh`): Electron, the page, the backend. Brings no Python, ffmpeg or Deno. |
| `Ametone-<version>-x86_64.AppImage` | Runs on any recent Linux: the folder plus its own Python, ffmpeg and Deno (`appimage/build.sh`). |
| `Ametone-<version>-x86_64.flatpak` | A Flatpak bundle: `flatpak install --user Ametone-<version>-x86_64.flatpak`. |
| `io.github.sadigaxund.Ametone.yml`, `python3-deps.json` | The Flatpak manifest pointing at this release's tarball, and its Python packages: what Flathub builds. |
| `docker-compose.yml`, `SHA256SUMS` | The server's Compose file; checksums of everything above. |

By hand: Actions › Desktop packages (Linux) › Run workflow, with a branch or tag and a version. Without "Attach to the
release" it is a test: the files stay with the run (its Artifacts). From the command line:
`gh workflow run desktop.yml -f ref=feat/react-port -f version=0.0.0-test`.

## Building here

```sh
cd frontend && npm ci && npm run build && cd ../desktop && npm ci && cd ..
packaging/build-desktop.sh 2026.12.0          # dist/ametone-desktop-2026.12.0-linux-x64.tar.gz
packaging/appimage/build.sh 2026.12.0         # needs uv
```

The Flatpak needs `python3-deps.json` (from a release, or made as in the workflow's `flatpak-deps` job) beside the
manifest, and Flatpak's builder (`flatpak install flathub org.flatpak.Builder`):

```sh
python3 packaging/flatpak/render.py local dist/ametone-desktop-2026.12.0-linux-x64.tar.gz > packaging/flatpak/build.yml
flatpak run org.flatpak.Builder --user --install-deps-from=flathub --force-clean --install build-flatpak packaging/flatpak/build.yml
```

## Flathub

### Once: the first submission (the owner, with the GitHub account that owns `sadigaxund`)

1. Publish a release, so the workflow attaches `io.github.sadigaxund.Ametone.yml` and `python3-deps.json`.
2. Add screenshots to `packaging/linux/io.github.sadigaxund.Ametone.metainfo.xml` (Flathub refuses an app without):
   PNGs in the repository (say `packaging/screenshots/`), listed as
   `<screenshots><screenshot type="default"><image>https://raw.githubusercontent.com/sadigaxund/Ametone/<tag>/packaging/screenshots/library.png</image></screenshot></screenshots>`.
   Release again, so the attached manifest's tarball carries them.
3. Check both files: `flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest io.github.sadigaxund.Ametone.yml`.
4. Fork https://github.com/flathub/flathub, make a branch from its `new-pr` branch, put the two files at the top, and
   open a pull request against `new-pr` titled "Add io.github.sadigaxund.Ametone". The `io.github.sadigaxund` id is
   yours because the GitHub account is: sign in at https://flathub.org with it to verify the app afterwards.
5. Answer the reviewers (they may ask why it needs network: servers and source plugins; and the music and Downloads
   folders: the library and imports). Once merged, Flathub makes `flathub/io.github.sadigaxund.Ametone` and gives
   you write access to it.

### Every release after that: nothing by hand

Flathub's checker reads each manifest's `x-checker-data` several times a day. When a new Ametone release appears it
opens a pull request in `flathub/io.github.sadigaxund.Ametone` with the new tarball address and checksum; its build
runs by itself; merging it publishes the update. Deno updates come the same way.
By hand only when `packaging/requirements.txt` changes (a new Python package): copy the release's `python3-deps.json`
into that pull request.
