import hashlib
from pathlib import Path


def file_sha256(file_path: Path) -> str:
    with file_path.open("rb") as opened_file:
        return hashlib.file_digest(opened_file, "sha256").hexdigest()


def bytes_sha256(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()
