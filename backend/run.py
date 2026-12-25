"""Start the clinic API reliably, no matter which folder you launch it from.

Usage (from any directory):

    python run.py                 # http://127.0.0.1:8000
    python run.py --no-reload
    python run.py --port 8001

The original ``uvicorn app.main:app --reload`` command only works when the
current directory is ``backend/``. This wrapper fixes the working directory
and Python import path first, so the app, ``backend/.env`` and ``clinic.db``
are always found.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent

# Make ``app.main`` importable and resolve .env / SQLite paths against backend/.
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
os.chdir(BACKEND_DIR)

import uvicorn  # noqa: E402  (must come after the path/cwd setup above)


def main() -> None:
    args = sys.argv[1:]

    host = "127.0.0.1"
    if "--host" in args:
        host = args[args.index("--host") + 1]

    port = 8000
    if "--port" in args:
        port = int(args[args.index("--port") + 1])

    uvicorn.run(
        "app.main:app",
        host=host,
        port=port,
        reload="--no-reload" not in args,
    )


if __name__ == "__main__":
    main()
