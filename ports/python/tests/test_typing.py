"""Values that the type checkers must accept, and others that mypy must refuse."""

from pathlib import Path
from typing import TypedDict
from uuid import UUID

import pytest
from mypy import api
from shared_cases import UUID_TEXT

from lacre import Lacre

REFUSED_PREAMBLE = """\
import dataclasses
import datetime
import decimal

from lacre import Lacre

@dataclasses.dataclass
class Point:
    x: int

lacre = Lacre("a passphrase of this test")
"""

REFUSED_CALLS = [
    "lacre.seal(datetime.date(2026, 1, 1))",
    "lacre.seal(decimal.Decimal(1))",
    "lacre.seal({1, 2})",
    'lacre.seal({1: "a"})',
    "lacre.seal(Point(1))",
    "lacre.seal(object())",
    "Lacre(None)",
    "lacre.open(None)",
    "lacre.seal(1, expires_in=1.5)",
    "lacre.seal(1, purpose=1)",
]

ACCEPTED_CALL = 'lacre.seal({"when": datetime.date(2026, 1, 1)})'


class Filters(TypedDict):
    status: list[str]
    page: int


def test_values_kept_in_variables_are_accepted(lacre: Lacre) -> None:
    mixed_dict = {"status": ["active", "pending"], "minPrice": 20, "search": "lamp"}
    mixed_list = [1, "a", None, [2.5], {"b": True}]
    typed_dict: Filters = {"status": ["active"], "page": 3}
    identifiers = [UUID(UUID_TEXT)]
    counts = {"a": 1}
    pair = ("a", 1)
    assert lacre.open(lacre.seal(mixed_dict)).value == mixed_dict
    assert lacre.open(lacre.seal(mixed_list)).value == mixed_list
    assert lacre.open(lacre.seal(typed_dict)).value == typed_dict
    assert lacre.open(lacre.seal(identifiers)).value == [UUID_TEXT]
    assert lacre.open(lacre.seal(counts)).value == counts
    assert lacre.open(lacre.seal(pair)).value == ["a", 1]
    opened = lacre.open(lacre.seal(counts))
    assert lacre.open(lacre.seal(opened.value)) == opened


def test_mypy_refuses_the_calls_that_can_never_work(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls = [*REFUSED_CALLS, ACCEPTED_CALL]
    program = tmp_path / "calls.py"
    program.write_text(REFUSED_PREAMBLE + "\n".join(calls), encoding="utf-8")
    monkeypatch.chdir(tmp_path)
    output, problems, _status = api.run(["--strict", "--no-pretty", program.name])
    assert problems == ""
    first_call = len(REFUSED_PREAMBLE.splitlines()) + 1
    refused = {
        int(line.split(":")[1]) for line in output.splitlines() if ": error: " in line
    }
    assert refused == set(range(first_call, first_call + len(REFUSED_CALLS)))
