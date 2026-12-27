import csv
from collections.abc import Sequence
from pathlib import Path

from pydantic import BaseModel


def write_table(rows: Sequence[BaseModel], row_model: type[BaseModel], table_path: Path) -> None:
    table_path.parent.mkdir(parents=True, exist_ok=True)
    with table_path.open("w", encoding="utf-8", newline="") as table_file:
        writer = csv.DictWriter(table_file, fieldnames=list(row_model.model_fields))
        writer.writeheader()
        writer.writerows(row.model_dump(mode="json") for row in rows)
