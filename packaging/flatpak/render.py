"""Fill the manifest's Ametone source with a tarball on this machine (CI builds the bundle from the one it just made):

  python packaging/flatpak/render.py <path to ametone-desktop-<version>-linux-x64.tar.gz> > build.yml
"""
import hashlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    path = os.path.abspath(sys.argv[1])
    with open(path, "rb") as fh:
        sha = hashlib.sha256(fh.read()).hexdigest()
    src = f"""- type: archive
        path: {path}
        sha256: {sha}"""
    with open(os.path.join(HERE, "io.github.sadigaxund.Ametone.yml"), encoding="utf-8") as fh:
        text = fh.read()
    sys.stdout.write(text.replace("      @AMETONE_SOURCE@", "      " + src))


if __name__ == "__main__":
    main()
