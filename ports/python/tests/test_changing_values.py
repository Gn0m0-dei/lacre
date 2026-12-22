import sys
from collections.abc import Iterator, Mapping
from itertools import count
from threading import Event, Thread

import pytest
from patterns import exactly

from lacre import Lacre
from lacre._value_writer import encode_value


class AppendingMapping(Mapping[str, int]):
    """A mapping that changes the list that holds it while it is read."""

    def __init__(self, owner: list[object]) -> None:
        self.owner = owner

    def __getitem__(self, key: str) -> int:
        return 1

    def __iter__(self) -> Iterator[str]:
        self.owner.append(9)
        return iter(("x",))

    def __len__(self) -> int:
        return 1


class RepeatingMapping(Mapping[str, int]):
    def __getitem__(self, key: str) -> int:
        return 1

    def __iter__(self) -> Iterator[str]:
        return iter(("a", "a"))

    def __len__(self) -> int:
        return 2


@pytest.fixture
def _frequent_switches() -> Iterator[None]:
    interval = sys.getswitchinterval()
    sys.setswitchinterval(1e-6)
    yield
    sys.setswitchinterval(interval)


def test_a_list_that_grows_while_it_is_read_is_sealed_as_it_was() -> None:
    changing: list[object] = []
    changing.extend((AppendingMapping(changing), 2))
    assert encode_value(changing).hex() == "82a161780102"


def test_a_key_repeated_by_a_mapping_is_refused() -> None:
    with pytest.raises(
        ValueError, match=exactly("lacre: the value has a repeated key")
    ):
        encode_value(RepeatingMapping())


@pytest.mark.usefixtures("_frequent_switches")
def test_a_dict_and_a_list_changed_by_another_thread_are_sealed(lacre: Lacre) -> None:
    fields = {f"field{number}": number for number in range(500)}
    numbers = list(range(500))
    stopped = Event()

    def change() -> None:
        for number in count():
            if stopped.is_set():
                return
            fields[f"extra{number % 50}"] = number
            fields.pop(f"extra{(number + 25) % 50}", None)
            numbers.append(number)
            numbers.pop()

    changer = Thread(target=change)
    changer.start()
    try:
        for _ in range(300):
            value = lacre.open(lacre.seal({"fields": fields, "numbers": numbers})).value
            assert isinstance(value, dict)
            sealed_fields = value["fields"]
            assert isinstance(sealed_fields, dict)
            assert len(sealed_fields) >= 500
    finally:
        stopped.set()
        changer.join()
