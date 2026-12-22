import copy
import inspect
import pickle
import pprint
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from hashlib import pbkdf2_hmac
from typing import Final, NoReturn
from uuid import UUID

import pytest
from patterns import exactly
from shared_cases import (
    LIFETIME,
    NOW,
    PASSPHRASE,
    PURPOSE,
    SECRET,
    UUID_TEXT,
)

import lacre as package
from lacre import ExpiredError, InvalidTokenError, Lacre, Opened
from lacre import _crypto as crypto_module
from lacre._base64url import decode as decode_base64url

KEY: Final = "\N{KEY}"
MAIN_KEY: Final = bytes.fromhex(
    "e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0"
)
NANOSECONDS_PER_SECOND: Final = 1_000_000_000
LAST_NANOSECOND: Final = NANOSECONDS_PER_SECOND - 1
ITERATIONS: Final = 600_000
PLATFORM_FAILURE: Final = "the platform failed"
PASSPHRASE_MESSAGE: Final = (
    "lacre: the passphrase must be well-formed Unicode text of at least 16 characters"
)
MISSING_PASSPHRASE_MESSAGE: Final = (
    "lacre: the passphrase is missing: it needs at least 16 characters"
)
NOT_PICKLABLE_MESSAGE: Final = "lacre: a Lacre object holds a key and cannot be pickled"


def _fail(*_arguments: object, **_options: object) -> NoReturn:
    raise OSError(PLATFORM_FAILURE)


def _set_clock(monkeypatch: pytest.MonkeyPatch, nanoseconds: int) -> None:
    monkeypatch.setattr(time, "time_ns", lambda: nanoseconds)


def test_the_package_exports_only_its_documented_names() -> None:
    assert sorted(package.__all__) == [
        "ExpiredError",
        "InvalidTokenError",
        "Lacre",
        "LacreError",
        "LacreValue",
        "Opened",
        "SealableValue",
        "VersionError",
    ]


def test_no_public_function_takes_random_bytes_or_a_clock() -> None:
    assert list(inspect.signature(Lacre).parameters) == ["passphrase"]
    assert [name for name in dir(Lacre) if not name.startswith("_")] == ["open", "seal"]
    assert list(inspect.signature(Lacre.seal).parameters) == [
        "self",
        "value",
        "expires_in",
        "purpose",
    ]
    assert list(inspect.signature(Lacre.open).parameters) == [
        "self",
        "token",
        "purpose",
    ]


def test_a_dictionary_of_uuids_comes_back_as_text(lacre: Lacre) -> None:
    identifiers = [UUID(UUID_TEXT), UUID(int=0)]
    filters = {"ids": identifiers}
    opened = lacre.open(lacre.seal(filters))
    assert opened == Opened(
        value={"ids": [UUID_TEXT, str(UUID(int=0))]}, expires_at=None
    )


def test_the_same_value_gives_two_tokens(lacre: Lacre) -> None:
    first, second = lacre.seal(SECRET), lacre.seal(SECRET)
    assert first[2:23] != second[2:23]
    assert first[24:] != second[24:]


def test_each_of_the_16_random_bytes_varies(lacre: Lacre) -> None:
    randoms = [decode_base64url(lacre.seal(3))[1:17] for _ in range(100)]
    assert [len(set(column)) > 1 for column in zip(*randoms, strict=True)] == [
        True
    ] * 16


def test_a_token_opens_only_with_its_passphrase_and_purpose(lacre: Lacre) -> None:
    token = lacre.seal(3, purpose=PURPOSE)
    assert lacre.open(token, purpose=PURPOSE).value == 3
    with pytest.raises(InvalidTokenError):
        lacre.open(token)
    with pytest.raises(InvalidTokenError):
        Lacre(f"{PASSPHRASE}!").open(token, purpose=PURPOSE)


def test_the_clock_is_the_current_second_rounded_down(
    lacre: Lacre, monkeypatch: pytest.MonkeyPatch
) -> None:
    _set_clock(monkeypatch, NOW * NANOSECONDS_PER_SECOND + LAST_NANOSECOND)
    token = lacre.seal(3, expires_in=LIFETIME)
    expiry = NOW + LIFETIME
    _set_clock(monkeypatch, expiry * NANOSECONDS_PER_SECOND + LAST_NANOSECOND)
    assert lacre.open(token).expires_at == datetime.fromtimestamp(expiry, tz=UTC)
    _set_clock(monkeypatch, (expiry + 1) * NANOSECONDS_PER_SECOND)
    with pytest.raises(ExpiredError):
        lacre.open(token)


@pytest.mark.parametrize(
    ("passphrase", "message"),
    [
        (None, MISSING_PASSPHRASE_MESSAGE),
        (b"a" * 32, PASSPHRASE_MESSAGE),
        (16, PASSPHRASE_MESSAGE),
        (["a"] * 16, PASSPHRASE_MESSAGE),
    ],
)
def test_passphrase_that_is_not_text_is_refused_at_once(
    passphrase: str, message: str
) -> None:
    with pytest.raises(TypeError, match=exactly(message)):
        Lacre(passphrase)


@pytest.mark.parametrize(
    "passphrase",
    [
        pytest.param("", id="empty"),
        pytest.param("a" * 15, id="15-characters"),
        pytest.param(KEY * 15, id="15-emojis-of-60-bytes"),
        pytest.param(f"{'a' * 20}\ud83d", id="lone-high-surrogate"),
        pytest.param("\ud83d\udd11" * 16, id="surrogate-pairs"),
    ],
)
def test_wrong_passphrase_is_refused_and_not_shown(passphrase: str) -> None:
    with pytest.raises(ValueError, match=exactly(PASSPHRASE_MESSAGE)) as raised:
        Lacre(passphrase)
    assert type(raised.value) is ValueError
    assert raised.value.__context__ is None


@pytest.mark.parametrize("passphrase", ["a" * 16, KEY * 16, " " * 16, "a" * 100_000])
def test_passphrase_of_16_characters_or_more_is_accepted(passphrase: str) -> None:
    lacre = Lacre(passphrase)
    assert lacre.open(lacre.seal(3)).value == 3


def test_the_slow_derivation_runs_once_when_the_object_is_made(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    iterations: list[int] = []

    def counted(
        name: str, password: bytes, salt: bytes, rounds: int, size: int
    ) -> bytes:
        iterations.append(rounds)
        return pbkdf2_hmac(name, password, salt, rounds, size)

    monkeypatch.setattr(crypto_module, "pbkdf2_hmac", counted)
    lacre = Lacre(PASSPHRASE)
    assert iterations == [ITERATIONS]
    token = lacre.seal(3)
    assert all(lacre.open(token).value == 3 for _ in range(1000))
    assert iterations == [ITERATIONS]


def test_one_object_serves_many_threads(lacre: Lacre) -> None:
    def round_trip(number: int) -> bool:
        opened = lacre.open(lacre.seal([number], purpose=PURPOSE), purpose=PURPOSE)
        return opened.value == [number]

    with ThreadPoolExecutor(max_workers=4) as executor:
        assert all(executor.map(round_trip, range(400)))


def test_a_failure_of_the_derivation_passes_through(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(crypto_module, "pbkdf2_hmac", _fail)
    with pytest.raises(OSError, match=PLATFORM_FAILURE):
        Lacre(PASSPHRASE)


def test_a_failure_of_the_random_source_issues_no_token(
    lacre: Lacre, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(secrets, "token_bytes", _fail)
    with pytest.raises(OSError, match=PLATFORM_FAILURE):
        lacre.seal(3)


def test_a_failure_of_the_cipher_passes_through(
    lacre: Lacre, monkeypatch: pytest.MonkeyPatch
) -> None:
    class BrokenCipher:
        def __init__(self, key: bytes) -> None:
            self.encrypt = _fail
            self.decrypt = _fail

    token = lacre.seal(3)
    monkeypatch.setattr(crypto_module, "AESGCM", BrokenCipher)
    with pytest.raises(OSError, match=PLATFORM_FAILURE):
        lacre.seal(3)
    with pytest.raises(OSError, match=PLATFORM_FAILURE):
        lacre.open(token)


def test_the_object_shows_no_secret(lacre: Lacre) -> None:
    members = [value for _, value in inspect.getmembers(lacre)]
    shown = " ".join((repr(lacre), str(lacre), pprint.pformat(lacre), repr(members)))
    for secret in (PASSPHRASE, MAIN_KEY.hex(), repr(MAIN_KEY)[2:-1]):
        assert secret not in shown
    with pytest.raises(TypeError):
        vars(lacre)


@pytest.mark.parametrize("protocol", range(pickle.HIGHEST_PROTOCOL + 1))
def test_the_object_cannot_be_pickled(lacre: Lacre, protocol: int) -> None:
    with pytest.raises(TypeError, match=exactly(NOT_PICKLABLE_MESSAGE)):
        pickle.dumps(lacre, protocol)


def test_a_copy_of_the_object_is_the_object(lacre: Lacre) -> None:
    assert copy.copy(lacre) is lacre
    assert copy.deepcopy({"lacre": lacre})["lacre"] is lacre


def test_the_opened_result_does_not_print_its_value(lacre: Lacre) -> None:
    opened = lacre.open(lacre.seal(SECRET))
    assert opened.value == SECRET
    assert repr(opened) == "Opened(expires_at=None)"
