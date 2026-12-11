"""`python -m ametone` (or `python backend/main.py`, or the `ametone` command after `pip install .`): start the server.

The app reads --save-dir and --cache-dir itself (see app.get_config), so they pass straight through.
"""
import argparse
import os
import sys



def main() -> None:
    parser = argparse.ArgumentParser(prog="ametone", description="Ametone server")
    parser.add_argument("--save-dir", help="Music library folder (without it: browser download mode)")
    parser.add_argument("--cache-dir", help="Working cache + index (default ~/.cache/ametone)")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--demo", action="store_true",
                        help="Run on a made-up library with a year of listening (in <cache dir>/demo; your library is not touched)")
    parser.add_argument("--demo-reset", action="store_true", help="With --demo: make the demo library again from scratch")
    args = parser.parse_args()  # --help and typos; the app reads --save-dir/--cache-dir from the command line itself

    if args.demo or args.demo_reset:
        if args.save_dir:
            parser.error("--demo uses its own library, so leave out --save-dir")
        from . import demo

        print("Preparing the demo library (the first time makes its audio and takes a minute)...", flush=True)
        library, cache = demo.prepare(args.cache_dir or os.getenv("CACHE_DIRECTORY") or os.path.expanduser("~/.cache/ametone"), args.demo_reset)
        # The app reads its folders from the command line and the environment when it is imported.
        sys.argv = [sys.argv[0]]
        os.environ.update(SAVE_DIRECTORY=library, CACHE_DIRECTORY=cache, AMETONE_DEMO="1")
        os.environ.setdefault("AMETONE_AUTH", "off")  # a demo to look around in: no first-start setup

    import uvicorn

    from .app import app

    # Open streams (shared playback's /playback/events) would hold a stop forever: after 2 s they are closed, so the
    # shutdown still writes the waiting library changes (writeback.flush) instead of being killed.
    uvicorn.run(app, host=args.host, port=args.port, timeout_graceful_shutdown=2, server_header=False,
                # Our own handlers (config.py: console, AMETONE_LOG_FILE) take the server's lines too.
                log_config=None)


if __name__ == "__main__":
    main()
