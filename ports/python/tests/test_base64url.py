import string

import pytest
from hypothesis import example, given, reject
from hypothesis import strategies as st

from lacre._base64url import decode, encode
from lacre._errors import TamperedError

URL_ALPHABET = string.ascii_letters + string.digits + "-_"
LENIENT_DECODER_CHARACTERS = "=+/ \n\r\t\N{FULLWIDTH DIGIT NINE}\N{KELVIN SIGN}"

RFC_4648_SECTION_10 = [
    pytest.param(b"", "", id="rfc4648-section10-empty"),
    pytest.param(b"f", "Zg", id="rfc4648-section10-f"),
    pytest.param(b"fo", "Zm8", id="rfc4648-section10-fo"),
    pytest.param(b"foo", "Zm9v", id="rfc4648-section10-foo"),
    pytest.param(b"foob", "Zm9vYg", id="rfc4648-section10-foob"),
    pytest.param(b"fooba", "Zm9vYmE", id="rfc4648-section10-fooba"),
    pytest.param(b"foobar", "Zm9vYmFy", id="rfc4648-section10-foobar"),
]

CANONICAL_ACCEPTED = [
    pytest.param("", b"", id="spec-section2-empty-text"),
    pytest.param("_w", b"\xff", id="rfc4648-section5-underscore-is-63"),
    pytest.param("-w", b"\xfb", id="rfc4648-section5-hyphen-is-62"),
]

SPEC_SECTION_2_REJECTED = [
    pytest.param("Zg==", id="spec-section2-padding"),
    pytest.param("Zh", id="spec-section2-non-zero-four-trailing-bits"),
    pytest.param("Zm9", id="spec-section2-non-zero-two-trailing-bits"),
    pytest.param("Z", id="spec-section2-length-one-mod-four"),
    pytest.param("Zm9v\n", id="spec-section2-trailing-line-break"),
    pytest.param("Zm 9v", id="spec-section2-inner-space"),
    pytest.param("+w", id="spec-section2-standard-plus"),
    pytest.param("/w", id="spec-section2-standard-slash"),
    pytest.param("Zm\N{FULLWIDTH DIGIT NINE}v", id="spec-section2-fullwidth-digit"),
    pytest.param("\N{KELVIN SIGN}w", id="spec-section2-kelvin-sign"),
]


@pytest.mark.parametrize(("data", "text"), RFC_4648_SECTION_10)
def test_encode_matches_rfc4648_section10_without_padding(
    data: bytes, text: str
) -> None:
    assert encode(data) == text


@pytest.mark.parametrize(("data", "text"), RFC_4648_SECTION_10)
def test_decode_matches_rfc4648_section10_without_padding(
    data: bytes, text: str
) -> None:
    assert decode(text) == data


@pytest.mark.parametrize(("text", "data"), CANONICAL_ACCEPTED)
def test_decode_accepts_canonical_text(text: str, data: bytes) -> None:
    assert decode(text) == data


@pytest.mark.parametrize("text", SPEC_SECTION_2_REJECTED)
def test_decode_rejects_spec_section2_non_canonical_text(text: str) -> None:
    with pytest.raises(TamperedError) as raised:
        decode(text)
    assert str(raised.value) == "lacre: invalid token"
    assert raised.value.__cause__ is None
    assert raised.value.__context__ is None
    assert raised.value.__suppress_context__


@given(st.binary())
@example(b"")
@example(b"\xff")
@example(b"\xfb\xff")
def test_decode_inverts_encode_for_any_bytes(data: bytes) -> None:
    assert decode(encode(data)) == data


@given(st.binary())
def test_encode_emits_only_the_url_alphabet_without_padding(data: bytes) -> None:
    text = encode(data)
    assert set(text) <= set(URL_ALPHABET)
    assert len(text) % 4 != 1


@given(
    st.one_of(
        st.binary().map(encode),
        st.text(alphabet=URL_ALPHABET),
        st.text(alphabet=URL_ALPHABET + LENIENT_DECODER_CHARACTERS),
        st.text(),
    )
)
def test_accepted_text_re_encodes_to_itself(text: str) -> None:
    try:
        data = decode(text)
    except TamperedError:
        reject()
    assert encode(data) == text
