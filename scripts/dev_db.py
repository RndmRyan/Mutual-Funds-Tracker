"""
Local development database: a throw-away Postgres in ~/.fundlens-dev/pg (no Docker
needed). Kept outside the repo because Postgres cannot start from a path with spaces.

    python scripts/dev_db.py        # prints DATABASE_URL, runs until Ctrl-C
"""

import os
import time
from pathlib import Path

import pgserver

data_dir = Path(os.getenv("FUNDLENS_DEV_PGDATA", Path.home() / ".fundlens-dev" / "pg"))
data_dir.mkdir(parents=True, exist_ok=True)
server = pgserver.get_server(data_dir)
print(f"DATABASE_URL={server.get_uri()}", flush=True)
try:
    while True:
        time.sleep(3600)
except KeyboardInterrupt:
    pass
