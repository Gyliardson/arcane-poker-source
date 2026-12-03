"""Exclusive writer for the isolated local snapshots, held for the server lifespan."""

from contextlib import contextmanager
import os
from pathlib import Path


@contextmanager
def exclusive_writer(directory: Path):
    directory.mkdir(parents=True, exist_ok=True)
    with (directory / ".writer.lock").open("a+b") as stream:
        # Windows byte-range locks can extend beyond EOF.
        stream.seek(0)
        if os.name == "nt":
            from msvcrt import LK_NBLCK, locking

            acquire = lambda: locking(stream.fileno(), LK_NBLCK, 1)
        else:
            from fcntl import LOCK_EX, LOCK_NB, flock

            acquire = lambda: flock(stream, LOCK_EX | LOCK_NB)
        try:
            acquire()
        except OSError as error:
            raise RuntimeError("Isolated storage requires one writer process per data directory") from error
        yield
