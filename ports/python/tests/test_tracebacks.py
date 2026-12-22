import gc
import weakref
from collections.abc import Iterator
from types import FrameType
from typing import Final, NoReturn

import pytest
from shared_cases import NOW, PASSPHRASE, PURPOSE, RANDOM, SECRET, ciphers
from vector_types import NegativeVector, VectorFile

from lacre import ExpiredError, Lacre, LacreError
from lacre import _crypto as crypto_module
from lacre._model import Content, Secret, TokenCipher
from lacre._token import open_with, seal_with

APPLICATION_FAILURE: Final = "the application was handling an error of its own"
PACKAGE: Final = "lacre."

SPEC_SECTION_8_SECRETS: Final = {
    "main": "e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0",
    "key": "703486f8970035b6210d2605507f515ca3acc262f918f0633bdc2861382a91fd",
    "nonce": "4d78a3deb80d260c768036da",
}
SPEC_SECTION_8_RANDOM: Final = bytes.fromhex("000102030405060708090a0b0c0d0e0f")
SPEC_SECTION_8_TOKEN: Final = (
    "IAABAgMEBQYHCAkKCwwNDg_0CWfShs_vj9Gr05QMkhC61w8rv2uMG7f8l7-JxBawhXELLAodzFDYl47_"
    "N_hljS2aEUSir46L1VuL4Vh1oKA"
)
SPEC_SECTION_8_EXPIRY: Final = 1767229200
SPEC_SECTION_8_CONTENT: Final = "1a6955c710a3626964"
SPEC_SECTION_8_VALUE: Final = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6"


def _package_frames(error: BaseException) -> Iterator[FrameType]:
    traceback = error.__traceback__
    while traceback is not None:
        if traceback.tb_frame.f_globals["__name__"].startswith(PACKAGE):
            yield traceback.tb_frame
        traceback = traceback.tb_next


def _shown_locals(error: BaseException) -> str:
    return " ".join(
        value.hex() if isinstance(value, bytes) else repr(value)
        for frame in _package_frames(error)
        for value in frame.f_locals.values()
    )


def test_an_expired_error_holds_no_key_and_no_value_in_its_frames() -> None:
    with pytest.raises(ExpiredError) as raised:
        open_with(
            SPEC_SECTION_8_TOKEN,
            cipher_for=ciphers(),
            purpose=PURPOSE,
            now=SPEC_SECTION_8_EXPIRY + 1,
        )
    shown = _shown_locals(raised.value)
    assert PURPOSE in shown
    for secret in (
        *SPEC_SECTION_8_SECRETS.values(),
        SPEC_SECTION_8_CONTENT,
        SPEC_SECTION_8_VALUE,
    ):
        assert secret not in shown


def test_no_token_error_holds_the_decrypted_content_in_its_frames(
    vector_file: VectorFile,
) -> None:
    def frame_names(vector: NegativeVector) -> set[str]:
        with pytest.raises(LacreError) as raised:
            open_with(
                vector["token"],
                cipher_for=ciphers(vector["passphrase"]),
                purpose=vector.get("purpose"),
                now=vector.get("now", 0),
            )
        return {frame.f_code.co_name for frame in _package_frames(raised.value)}

    malformed = [
        vector
        for vector in vector_file["negative"]
        if vector["name"].startswith(("content-", "expired-", "tag-"))
    ]
    assert malformed
    for vector in malformed:
        assert frame_names(vector) == {"open_with"}


def test_token_errors_hide_the_error_that_the_application_was_handling(
    lacre: Lacre,
) -> None:
    def open_while_handling() -> None:
        try:
            raise RuntimeError(APPLICATION_FAILURE)
        except RuntimeError:
            lacre.open(lacre.seal(SECRET, purpose=PURPOSE))

    with pytest.raises(LacreError) as raised:
        open_while_handling()
    assert raised.value.__cause__ is None
    assert raised.value.__suppress_context__


class Interrupted(BaseException):
    """What a signal handler may raise at any point, such as a time limit."""


class CallerObject:
    pass


def _interrupt(*_arguments: object, **_options: object) -> NoReturn:
    raise Interrupted


@pytest.mark.parametrize("name", ["HKDF", "AESGCM", "TokenCipher"])
def test_a_failure_while_a_key_is_derived_holds_no_key_in_its_frames(
    name: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    cipher_for = ciphers()
    monkeypatch.setattr(crypto_module, name, _interrupt)
    with pytest.raises(Interrupted) as raised:
        cipher_for(SPEC_SECTION_8_RANDOM, PURPOSE.encode())
    shown = _shown_locals(raised.value)
    assert SPEC_SECTION_8_RANDOM.hex() in shown
    for secret in SPEC_SECTION_8_SECRETS.values():
        assert secret not in shown


def test_a_failure_of_the_slow_derivation_holds_no_passphrase_in_its_frames(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(crypto_module, "pbkdf2_hmac", _interrupt)
    with pytest.raises(Interrupted) as raised:
        Lacre(PASSPHRASE)
    shown = _shown_locals(raised.value)
    assert PASSPHRASE not in shown
    assert PASSPHRASE.encode().hex() not in shown


@pytest.mark.parametrize(
    ("passphrase", "error"),
    [
        pytest.param("secret-phrase", ValueError, id="short"),
        pytest.param("secret-phrase-that-is-long\ud83d", ValueError, id="surrogate"),
        pytest.param(b"secret-phrase-that-is-long", TypeError, id="bytes"),
    ],
)
def test_a_refused_passphrase_is_not_in_the_frames(
    passphrase: str, error: type[Exception]
) -> None:
    with pytest.raises(error) as raised:
        Lacre(passphrase)
    assert list(_package_frames(raised.value))
    shown = _shown_locals(raised.value)
    assert "secret-phrase" not in shown
    assert b"secret-phrase".hex() not in shown


def test_the_internal_objects_print_no_secret() -> None:
    cipher = ciphers()(RANDOM, b"")
    assert repr(cipher.nonce) not in repr(cipher)
    assert isinstance(cipher, TokenCipher)
    assert SECRET not in repr(Content(expiry=None, value=SECRET))
    assert SECRET not in repr(Secret(SECRET.encode()))


def test_a_token_error_keeps_nothing_of_the_caller_alive() -> None:
    token = seal_with(
        1, cipher_for=ciphers(), expires_in=1, purpose=None, random=RANDOM, now=NOW
    )

    def fail_to_open() -> weakref.ref[CallerObject]:
        held = CallerObject()
        reference = weakref.ref(held)
        try:
            open_with(token, cipher_for=ciphers(), purpose=None, now=NOW + 2)
        except LacreError:
            return reference
        raise AssertionError

    gc.disable()
    try:
        assert fail_to_open()() is None
    finally:
        gc.enable()
