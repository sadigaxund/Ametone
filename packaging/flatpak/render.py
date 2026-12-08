"""Fill the manifest's Ametone source (@AMETONE_SOURCE@).

  python packaging/flatpak/render.py release <version> <sha256> > io.github.sadigaxund.Ametone.yml
      the release's tarball on GitHub, with x-checker-data so Flathub's bot proposes each new release by itself
  python packaging/flatpak/render.py local <path to tarball> > build.yml
      a tarball on this machine (CI builds the bundle from the one it just made)
"""
import hashlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = "sadigaxund/Ametone"


def main() -> None:
    mode = sys.argv[1]
    if mode == "release":
        version, sha = sys.argv[2], sys.argv[3]
        src = f"""- type: archive
        url: https://github.com/{REPO}/releases/download/v{version}/ametone-desktop-{version}-linux-x64.tar.gz
        sha256: {sha}
        x-checker-data:
          type: json
          url: https://api.github.com/repos/{REPO}/releases/latest
          version-query: .tag_name | sub("^v"; "")
          url-query: '"https://github.com/{REPO}/releases/download/v" + $version + "/ametone-desktop-" + $version + "-linux-x64.tar.gz"'"""
    elif mode == "local":
        path = os.path.abspath(sys.argv[2])
        with open(path, "rb") as fh:
            sha = hashlib.sha256(fh.read()).hexdigest()
        src = f"""- type: archive
        path: {path}
        sha256: {sha}"""
    else:
        sys.exit(__doc__)
    with open(os.path.join(HERE, "io.github.sadigaxund.Ametone.yml"), encoding="utf-8") as fh:
        text = fh.read()
    sys.stdout.write(text.replace("      @AMETONE_SOURCE@", "      " + src))


if __name__ == "__main__":
    main()
