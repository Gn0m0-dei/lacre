import base64
import binascii
import re
import time
import traceback
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Final

import pytest
from shared_cases import MASTER_KEY, SECOND_KEY

from lacre import (
    BYTES,
    ID_SET,
    Decoded,
    Mode,
    StaticKeyring,
    UnknownKeyError,
    adecode,
    aencode,
    decode,
    encode,
    keyring,
)
from snippets.codec import CURSOR, Cursor, SortDirection, codec
from snippets.codecs import codecs
from snippets.errors import errors
from snippets.expiry import expiry
from snippets.generate_key import generate_key
from snippets.padding import padding
from snippets.python_async import python_async
from snippets.quick_start import quick_start
from snippets.reissue import reissue
from snippets.resolver import resolver
from snippets.rotation import rotation

KEY_VARIABLE: Final = "LACRE_MASTER_KEY"
FAVORITES: Final = "favorites"
LEGACY: Final = "legacy"
FAVORITE_IDS: Final = [5, 12, 87]
SEVEN_DAYS: Final = timedelta(days=7)
FIXED_NOW: Final = datetime(2026, 12, 8, 12, tzinfo=UTC)
NANOSECONDS_PER_SECOND: Final = 1_000_000_000
GENERATED_KEY: Final = re.compile(r"\A[A-Za-z0-9_-]{43}\Z")
MASTER_KEY_BYTES: Final = 32
BASE64_QUANTUM: Final = 4
UNPADDED: Final = "="
LEGACY_SEPARATOR: Final = b","
OUTAGE_MESSAGE: Final = "key store unreachable"

PRINTABLE_KEY: Final = b"lacre-readme-example-key-32bytes"
NON_ASCII_CHARACTER: Final = "é"
EXTRA_KEY_CHARACTERS: Final = "AA"
EXTRA_KEY_BYTE: Final = b"!"
MASTER_KEY_LENGTH_ERROR: Final = "lacre: master keys must be 32 bytes"


def _base64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip(UNPADDED)


def _base64url_bytes(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + UNPADDED * (-len(text) % BASE64_QUANTUM))


def _keys(active: int) -> StaticKeyring:
    return keyring(active=active, keys={1: MASTER_KEY, 2: SECOND_KEY})


def _sealed_favorites(keys: StaticKeyring, ids: list[int] = FAVORITE_IDS) -> str:
    return encode(ids, codec=ID_SET, mode=Mode.SEAL, keys=keys, purpose=FAVORITES)


def _open_favorites(token: str, keys: StaticKeyring) -> Decoded[list[int]]:
    return decode(
        token, codecs={FAVORITES: ID_SET}, mode=Mode.SEAL, keys=keys, purpose=FAVORITES
    )


def _changed_character(token: str) -> str:
    return token[:-1] + ("B" if token.endswith("A") else "A")


def _parse_legacy_favorites(legacy: bytes) -> list[int]:
    return [int(part) for part in legacy.split(LEGACY_SEPARATOR)]


class UnreachableKeyring:
    active_key_id = 1

    def resolve(self, key_id: int, /) -> bytes | None:
        raise RuntimeError(OUTAGE_MESSAGE)


@dataclass(frozen=True, kw_only=True)
class BadKey:
    text: str | None
    key: bytes | None
    error: type[Exception]
    message: str


BAD_KEYS = [
    pytest.param(
        BadKey(text=None, key=None, error=KeyError, message=f"'{KEY_VARIABLE}'"),
        id="review-final-important2-unset",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY) + EXTRA_KEY_CHARACTERS,
            key=PRINTABLE_KEY,
            error=binascii.Error,
            message="",
        ),
        id="review-final-important2-length-1-mod-4",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY[:-1]),
            key=PRINTABLE_KEY[:-1],
            error=ValueError,
            message=MASTER_KEY_LENGTH_ERROR,
        ),
        id="review-final-important2-31-bytes",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY + EXTRA_KEY_BYTE),
            key=PRINTABLE_KEY + EXTRA_KEY_BYTE,
            error=ValueError,
            message=MASTER_KEY_LENGTH_ERROR,
        ),
        id="review-final-important2-33-bytes",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY)[:-1] + NON_ASCII_CHARACTER,
            key=PRINTABLE_KEY,
            error=ValueError,
            message="",
        ),
        id="review-final-important2-non-ascii",
    ),
]


def _key_forms(bad_key: BadKey) -> list[str]:
    forms = [] if bad_key.text is None else [bad_key.text, ascii(bad_key.text)[1:-1]]
    if bad_key.key is not None:
        forms += [
            bad_key.key.hex(),
            bad_key.key.hex().upper(),
            _base64url(bad_key.key),
            base64.b64encode(bad_key.key).decode("ascii").rstrip(UNPADDED),
            bad_key.key.decode("latin-1"),
            repr(bad_key.key)[2:-1],
        ]
    return forms


def test_generate_key_makes_32_random_bytes_as_base64url_text() -> None:
    master_key = generate_key()

    assert GENERATED_KEY.match(master_key)
    assert len(_base64url_bytes(master_key)) == MASTER_KEY_BYTES
    assert generate_key() != master_key


def test_quick_start_loads_a_generated_key_and_opens_the_favorite_ids_again(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv(KEY_VARIABLE, generate_key())

    result = quick_start()

    assert result == Decoded(
        codec=FAVORITES, value=FAVORITE_IDS, key_id=1, expires_at=None
    )
    assert capsys.readouterr() == ("", "")


@pytest.mark.parametrize("bad_key", BAD_KEYS)
def test_quick_start_fails_on_a_bad_key_without_showing_the_key(
    bad_key: BadKey, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv(KEY_VARIABLE, raising=False)
    if bad_key.text is not None:
        monkeypatch.setenv(KEY_VARIABLE, bad_key.text)

    with pytest.raises(bad_key.error) as raised:
        quick_start()

    assert type(raised.value) is bad_key.error
    assert str(raised.value).startswith(bad_key.message)
    shown = "".join(traceback.format_exception(raised.value))
    assert [form for form in _key_forms(bad_key) if form in shown] == []


def test_expiry_gives_the_token_an_expiry_seven_days_ahead(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fixed_now_ns = int(FIXED_NOW.timestamp()) * NANOSECONDS_PER_SECOND
    monkeypatch.setattr(time, "time_ns", lambda: fixed_now_ns)
    keys = _keys(1)

    result = _open_favorites(expiry(keys), keys)

    assert result.value == FAVORITE_IDS
    assert result.expires_at == FIXED_NOW + SEVEN_DAYS


def test_padding_gives_a_token_the_same_length_for_one_id_and_for_three() -> None:
    keys = _keys(1)
    token = padding(keys)
    one_id = encode(
        [5],
        codec=ID_SET,
        mode=Mode.SEAL,
        keys=keys,
        purpose=FAVORITES,
        pad=[64, 128, 256],
    )

    assert _open_favorites(token, keys).value == FAVORITE_IDS
    assert len(token) == len(one_id)


def test_rotation_makes_key_2_active_and_still_opens_a_key_1_token() -> None:
    token = _sealed_favorites(_keys(1))

    keys = rotation(MASTER_KEY, SECOND_KEY)

    assert keys.active_key_id == 2
    assert _open_favorites(token, keys).key_id == 1


async def test_resolver_loads_the_active_key_2_and_fails_on_a_key_the_store_lacks() -> (
    None
):
    async def load_master_key(key_id: int) -> bytes | None:
        return SECOND_KEY if key_id == 2 else None

    keys = resolver(load_master_key)
    token = await aencode(
        FAVORITE_IDS, codec=ID_SET, mode=Mode.SEAL, keys=keys, purpose=FAVORITES
    )
    key_one_token = _sealed_favorites(_keys(1))

    result = await adecode(
        token, codecs={FAVORITES: ID_SET}, mode=Mode.SEAL, keys=keys, purpose=FAVORITES
    )

    assert (result.key_id, result.value) == (2, FAVORITE_IDS)
    with pytest.raises(UnknownKeyError):
        await adecode(
            key_one_token,
            codecs={FAVORITES: ID_SET},
            mode=Mode.SEAL,
            keys=keys,
            purpose=FAVORITES,
        )


async def test_python_async_seals_and_opens_the_favorite_ids_awaiting_the_key() -> None:
    assert await python_async(_keys(1)) == FAVORITE_IDS


def test_reissue_moves_a_key_1_token_to_key_2_and_keeps_a_key_2_token() -> None:
    keys = _keys(2)
    current_token = reissue(keys)
    key_two_token = _sealed_favorites(keys)

    reissued = _open_favorites(current_token(_sealed_favorites(_keys(1))), keys)

    assert (reissued.key_id, reissued.value) == (2, FAVORITE_IDS)
    assert current_token(key_two_token) == key_two_token


def test_codecs_names_the_codec_that_opened_the_token_and_reads_legacy_bytes() -> None:
    keys = _keys(1)
    legacy_token = encode(
        LEGACY_SEPARATOR.join(str(id).encode() for id in FAVORITE_IDS),
        codec=BYTES,
        mode=Mode.SEAL,
        keys=keys,
        purpose=FAVORITES,
    )

    current = codecs(keys, _sealed_favorites(keys), _parse_legacy_favorites)
    legacy = codecs(keys, legacy_token, _parse_legacy_favorites)

    assert current == (FAVORITES, FAVORITE_IDS)
    assert legacy == (LEGACY, FAVORITE_IDS)


def test_errors_answers_the_ids_or_none_and_lets_an_outage_through() -> None:
    keys = _keys(1)
    token = _sealed_favorites(keys)

    assert errors(keys)(token) == FAVORITE_IDS
    assert errors(keys)(_changed_character(token)) is None
    with pytest.raises(RuntimeError, match=OUTAGE_MESSAGE):
        errors(UnreachableKeyring())(token)


def test_codec_signs_a_page_cursor_and_opens_it_again() -> None:
    result = codec(_keys(1))

    assert result == Decoded(
        codec="cursor",
        value=Cursor(position=4200, direction=SortDirection.DESCENDING),
        key_id=1,
        expires_at=None,
    )


@pytest.mark.parametrize("payload", [b"\x00\x00\x10\x68", b"\x00\x00\x10\x68\x01\x00"])
def test_codec_rejects_a_cursor_of_the_wrong_length(payload: bytes) -> None:
    with pytest.raises(ValueError, match="invalid cursor length"):
        CURSOR.decode(payload)


def test_codec_rejects_an_unknown_sort_direction() -> None:
    with pytest.raises(ValueError, match="SortDirection"):
        CURSOR.decode(b"\x00\x00\x10\x68\x02")


@pytest.mark.parametrize("position", [-1, 2**32])
def test_codec_rejects_a_position_outside_32_bits(position: int) -> None:
    with pytest.raises(ValueError, match="invalid cursor position"):
        CURSOR.encode(Cursor(position=position, direction=SortDirection.ASCENDING))
