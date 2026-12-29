import argparse
import os
from pathlib import Path

import uvicorn

from offmeta.app import create_app


def main() -> None:
    parser = argparse.ArgumentParser(prog="offmeta", description="Serve the game and its API.")
    parser.add_argument("command", choices=["serve"])
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8300")))
    args = parser.parse_args()
    db = Path(os.environ.get("OFFMETA_DB", "data/offmeta.sqlite"))
    db.parent.mkdir(parents=True, exist_ok=True)
    web = Path("frontend/dist")
    # one process: the rate limit and the write lock live in it
    uvicorn.run(create_app(db, web if web.is_dir() else None), host=args.host, port=args.port)
