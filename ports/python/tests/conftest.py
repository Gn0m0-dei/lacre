import json
from functools import cache
from pathlib import Path
from typing import Final

import pytest
from vector_types import VectorFile

VECTOR_FILE_PATH: Final = Path(__file__).parent.joinpath(
    "..", "..", "..", "spec", "vectors", "v1.json"
)


@cache
def read_vector_file() -> VectorFile:
    document: VectorFile = json.loads(VECTOR_FILE_PATH.read_text(encoding="utf-8"))
    return document


@pytest.fixture(scope="session")
def vector_file() -> VectorFile:
    return read_vector_file()


@pytest.fixture(scope="session")
def vector_keys(vector_file: VectorFile) -> dict[int, bytes]:
    return {
        int(key_id): bytes.fromhex(key) for key_id, key in vector_file["keys"].items()
    }


def pytest_generate_tests(metafunc: pytest.Metafunc) -> None:
    vectors = read_vector_file()
    if "positive_vector" in metafunc.fixturenames:
        metafunc.parametrize(
            "positive_vector",
            [
                pytest.param(vector, id=f"v1-vectors-{vector['name']}")
                for vector in vectors["positive"]
            ],
        )
    if "negative_vector" in metafunc.fixturenames:
        metafunc.parametrize(
            "negative_vector",
            [
                pytest.param(vector, id=f"v1-vectors-{vector['name']}")
                for vector in vectors["negative"]
            ],
        )
