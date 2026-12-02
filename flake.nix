{
  # The Ametone desktop app (docs/desktop-and-storage.md). The NAS server runs in Docker, not from this flake.
  #   nix run .#ametone-desktop      (or: nix build .#ametone-desktop && ./result/bin/ametone-desktop)
  description = "Ametone desktop app: Electron around the Ametone backend";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      system = "x86_64-linux";
      pkgs = nixpkgs.legacyPackages.${system};
      lib = pkgs.lib;

      # nixpkgs' default Python, whose packages come prebuilt from the binary cache. audioop-lts: pydub needs
      # audioop, which Python 3.13 removed (as in pyproject.toml).
      python = pkgs.python3.withPackages (ps: with ps; [
        fastapi uvicorn pydub audioop-lts mutagen pillow python-multipart numpy httpx yt-dlp
        pip # the app updates yt-dlp into its data folder on start (desktop/main.js)
      ]);

      src = lib.cleanSourceWith {
        src = ./.;
        filter = path: type:
          let rel = lib.removePrefix (toString ./. + "/") (toString path);
          in !(lib.hasInfix "node_modules" rel) && !(lib.hasPrefix "frontend/dist" rel)
             && !(lib.hasPrefix ".dev" rel) && !(lib.hasPrefix "skills" rel);
      };

      frontend = pkgs.buildNpmPackage {
        pname = "ametone-frontend";
        version = "3.5.0";
        src = "${src}/frontend";
        npmDepsHash = "sha256-nKYkOzdy/LLTogdQ1N9LD6iEH3FQKwIxTMpiWb3j/kQ=";
        installPhase = "cp -r dist $out";
      };

      # ffmpeg-full: the rubberband filter (speed/key effects) and sofalizer (headphone 3D).
      runtime = [ pkgs.ffmpeg-full pkgs.deno ];

      desktop = pkgs.stdenvNoCC.mkDerivation {
        pname = "ametone-desktop";
        version = "3.5.0";
        inherit src;
        nativeBuildInputs = [ pkgs.makeWrapper ];
        dontBuild = true;
        installPhase = ''
          app=$out/share/ametone
          mkdir -p $app/frontend $app/desktop $out/bin $out/libexec
          cp -r backend $app/backend
          cp -r ${frontend} $app/frontend/dist
          cp -r frontend/public $app/frontend/public
          cp desktop/main.js desktop/preload.js desktop/package.json $app/desktop/

          # The backend on 127.0.0.1:<port>; Electron passes the port.
          makeWrapper ${python}/bin/python $out/libexec/ametone-backend \
            --add-flags "-m uvicorn ametone.app:app --app-dir $app/backend --host 127.0.0.1" \
            --run 'set -- --port "$1"' \
            --prefix PATH : ${lib.makeBinPath runtime}

          makeWrapper ${pkgs.electron}/bin/electron $out/bin/ametone-desktop \
            --add-flags $app/desktop \
            --set AMETONE_BACKEND $out/libexec/ametone-backend \
            --set AMETONE_PYTHON ${python}/bin/python \
            --prefix PATH : ${lib.makeBinPath runtime}

          install -Dm644 frontend/public/icon-rounded-512.png $out/share/icons/hicolor/512x512/apps/ametone.png
          mkdir -p $out/share/applications
          cat > $out/share/applications/ametone.desktop <<EOF
          [Desktop Entry]
          Type=Application
          Name=Ametone
          Comment=Music library and YouTube audio downloader
          Exec=$out/bin/ametone-desktop
          Icon=ametone
          StartupWMClass=ametone
          Categories=AudioVideo;Audio;Player;
          EOF
        '';
        meta.mainProgram = "ametone-desktop";
      };
    in {
      packages.${system} = {
        ametone-desktop = desktop;
        youtify-desktop = desktop; # the old name, so a flake input set up before the rename still builds
        default = desktop;
      };
      apps.${system}.ametone-desktop = { type = "app"; program = "${desktop}/bin/ametone-desktop"; };
      apps.${system}.youtify-desktop = self.apps.${system}.ametone-desktop;
    };
}
