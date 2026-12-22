import json
from functools import cache
from pathlib import Path
from typing import Final

import pytest
from shared_cases import PASSPHRASE
from vector_types import VectorFile

from lacre import Lacre

VECTOR_FILE_PATH: Final = Path(__file__).parent.joinpath(
    "..", "..", "..", "spec", "vectors", "v2.json"
)


@cache
def read_vector_file() -> VectorFile:
    document: VectorFile = json.loads(VECTOR_FILE_PATH.read_text(encoding="utf-8"))
    return document


@pytest.fixture(scope="session")
def vector_file() -> VectorFile:
    return read_vector_file()


@pytest.fixture(scope="session")
def lacre() -> Lacre:
    return Lacre(PASSPHRASE)


def pytest_generate_tests(metafunc: pytest.Metafunc) -> None:
    vectors = read_vector_file()
    if "positive_vector" in metafunc.fixturenames:
        metafunc.parametrize(
            "positive_vector",
            [pytest.param(vector, id=vector["name"]) for vector in vectors["positive"]],
        )
    if "negative_vector" in metafunc.fixturenames:
        metafunc.parametrize(
            "negative_vector",
            [pytest.param(vector, id=vector["name"]) for vector in vectors["negative"]],
        )
