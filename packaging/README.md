# Desktop packages (Linux)

Made by `.github/workflows/desktop.yml` when a release is published, and attached to it:

| File | What it is |
|---|---|
| `ametone-desktop-<version>-linux-x64.tar.gz` | The app folder (`build-desktop.sh`): Electron, the page, the backend. Brings no Python, ffmpeg or Deno. |
| `Ametone-<version>-x86_64.AppImage` | Runs on any recent Linux: the folder plus its own Python, ffmpeg and Deno (`appimage/build.sh`). |
| `Ametone-<version>-x86_64.flatpak` | A Flatpak bundle: `flatpak install --user Ametone-<version>-x86_64.flatpak`. |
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

The Flatpak needs `python3-deps.json` beside the manifest (made as in the workflow's `flatpak-deps` job) and Flatpak's
builder (`flatpak install flathub org.flatpak.Builder`). Flathub is not used for now (owner, 2026-12-09).

```sh
python3 packaging/flatpak/render.py dist/ametone-desktop-2026.12.0-linux-x64.tar.gz > packaging/flatpak/build.yml
flatpak run org.flatpak.Builder --user --install-deps-from=flathub --force-clean --install build-flatpak packaging/flatpak/build.yml
```
