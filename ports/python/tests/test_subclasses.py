from typing import Final
from uuid import UUID

import pytest
from shared_cases import NOW, PASSPHRASE, PURPOSE, RANDOM, UUID_TEXT, ciphers

from lacre import Lacre, SealableValue
from lacre._token import open_with, seal_with
from lacre._value_writer import encode_value

SHOWN: Final = "something else"
SHORT: Final = "abc"


class OddText(str):
    """Text whose own methods all describe another one."""

    def __len__(self) -> int:
        return len(PASSPHRASE)

    def __str__(self) -> str:
        return SHOWN

    def __getitem__(self, _key: object) -> str:
        return SHOWN

    def __add__(self, _other: str) -> str:
        return SHOWN

    def encode(self, encoding: str = "utf-8", errors: str = "strict") -> bytes:
        return SHOWN.encode(encoding, errors)

    def replace(self, _old: str, _new: str, _count: object = -1) -> str:
        return SHOWN


class OddInteger(int):
    def __neg__(self) -> int:
        return 1

    def __lt__(self, _other: int) -> bool:
        return False

    def __le__(self, _other: int) -> bool:
        return True

    def __ge__(self, _other: int) -> bool:
        return True

    def __add__(self, _other: int) -> int:
        return 1

    def __radd__(self, _other: int) -> int:
        return 1

    def __rsub__(self, _other: int) -> int:
        return 1

    def to_bytes(self, *_arguments: object, **_options: object) -> bytes:
        return b"\x01"


class OddFloat(float):
    def is_integer(self) -> bool:
        return True

    def __int__(self) -> int:
        return 7

    def __le__(self, _other: float) -> bool:
        return True

    def __ge__(self, _other: float) -> bool:
        return True


class OddUuid(UUID):
    @property
    def bytes(self) -> bytes:
        return bytes(16)

    def __str__(self) -> str:
        return SHOWN


class OddList(list[int]):
    def __len__(self) -> int:
        return 5


ODD_VALUES = [
    pytest.param(OddText("lamp"), "lamp", id="str"),
    pytest.param(OddText(UUID_TEXT), UUID_TEXT, id="uuid-text"),
    pytest.param({OddText("lamp"): 1}, {"lamp": 1}, id="key"),
    pytest.param(OddInteger(-300), -300, id="int"),
    pytest.param(OddFloat(1.5), 1.5, id="float"),
    pytest.param(OddUuid(UUID_TEXT), UUID_TEXT, id="uuid"),
    pytest.param(OddList((1, 2)), [1, 2], id="list-with-another-length"),
]


@pytest.mark.parametrize(("odd", "plain"), ODD_VALUES)
def test_a_subclass_seals_as_the_value_of_its_base_type(
    odd: SealableValue, plain: SealableValue
) -> None:
    assert encode_value(odd) == encode_value(plain)


def test_an_integer_out_of_range_cannot_hide() -> None:
    with pytest.raises(ValueError, match="must be an integer from"):
        encode_value(OddInteger(2**53))


def test_a_short_passphrase_cannot_hide() -> None:
    with pytest.raises(ValueError, match="at least 16 characters"):
        Lacre(OddText(SHORT))


def test_a_passphrase_a_purpose_a_lifetime_and_a_token_are_their_base_values() -> None:
    odd = ciphers(OddText(PASSPHRASE))
    token = seal_with(
        1,
        cipher_for=odd,
        expires_in=OddInteger(300),
        purpose=OddText(PURPOSE),
        random=RANDOM,
        now=NOW,
    )
    opened = open_with(
        OddText(token), cipher_for=ciphers(PASSPHRASE), purpose=PURPOSE, now=NOW
    )
    assert opened.value == 1
    assert opened.expires_at is not None
    assert opened.expires_at.timestamp() == NOW + 300


def test_a_lifetime_below_1_cannot_hide() -> None:
    with pytest.raises(ValueError, match="whole number of seconds"):
        seal_with(
            1,
            cipher_for=ciphers(),
            expires_in=OddInteger(0),
            purpose=None,
            random=RANDOM,
            now=NOW,
        )
