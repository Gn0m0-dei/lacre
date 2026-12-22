# /// script
# requires-python = ">=3.11"
# dependencies = ["cbor2==6.3.0", "cryptography==51.0.1"]
#
# [tool.uv]
# exclude-newer = "2026-12-22T00:00:00Z"
# ///
"""Writes v2.json, the test vectors of SPEC.md, next to this file.

It shares no code with any lacre implementation. Run it from the repository root:

    uv run --no-project --script spec/vectors/generate.py

or, with the latest versions of its two dependencies:

    uv run --no-project --with cryptography --with cbor2 python spec/vectors/generate.py
"""

import base64
import functools
import hashlib
import json
import re
import uuid
from io import BytesIO
from pathlib import Path

import cbor2
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

LABEL = b"lacre-v2"
VERSION = 0x20
MAX_INTEGER = 2**53 - 1
UUID_TEXT = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")

PASSPHRASE = "test-vectors-only-passphrase"
OTHER_PASSPHRASE = "test-vectors-only-passphrasf"
# 16 code points, the shortest allowed. The accent of "cafe\u0301" is a code point
# of its own, so normalizing the passphrase breaks the vector.
NOT_ASCII_PASSPHRASE = "cafe\u0301-ñandú-🔑🌊🗝!"
assert len(NOT_ASCII_PASSPHRASE) == 16
# Trimming it or changing its case breaks the vector.
UNTOUCHED_PASSPHRASE = " Test-Vectors-Only-Passphrase "

EXPIRES_AT = 1767229200
MAX_EXPIRES_AT = 253402300799  # 9999-12-31T23:59:59Z
UUID = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6"
# "seal-idset-basic" of the v1 vectors, at the tag v1.0.0.
V1_TOKEN = "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ"


@functools.cache
def main_key(passphrase):
    return hashlib.pbkdf2_hmac("sha256", passphrase.encode(), LABEL, 600_000, 32)


def random_part(name):
    """Sixteen bytes that differ in every vector and never change."""
    return hashlib.sha256(b"lacre v2 vector " + name.encode()).digest()[:16]


def seal_bytes(content, random, passphrase=PASSPHRASE, purpose=None, version=VERSION):
    info = LABEL + b"\x00" + (purpose or "").encode()
    okm = HKDF(SHA256(), 44, salt=random, info=info).derive(main_key(passphrase))
    first = bytes([version])
    return first + random + AESGCM(okm[:32]).encrypt(okm[32:], content, first)


def text(token):
    return base64.urlsafe_b64encode(token).rstrip(b"=").decode()


def for_cbor2(value):
    """Turns a value into the Python objects that cbor2 writes in lacre's form."""
    match value:
        case float() if value.is_integer() and abs(value) <= MAX_INTEGER:
            return int(value)
        case str() if UUID_TEXT.fullmatch(value):
            return uuid.UUID(value)
        case list():
            return [for_cbor2(item) for item in value]
        case dict():
            keys = sorted(value, key=cbor2.dumps)
            return {key: for_cbor2(value[key]) for key in keys}
    return value


def content_of(value, expires_at=None):
    content = cbor2.dumps(expires_at) + cbor2.dumps(for_cbor2(value))
    stream = BytesIO(content)
    assert cbor2.load(stream) == expires_at
    assert cbor2.load(stream) == for_cbor2(value)
    assert stream.read() == b""
    return content


def nested(levels, innermost):
    """Lists and objects in turn, the outermost a list."""
    value = innermost
    for level in range(levels, 0, -1):
        value = [value] if level % 2 else {"a": value}
    return value


def inside_lists(levels, value):
    for _ in range(levels):
        value = [value]
    return value


def positive(name, value, *, passphrase=PASSPHRASE, purpose=None, expires_at=None, random=None):
    random = random or random_part(name)
    content = content_of(value, expires_at)
    return {
        "name": name,
        "passphrase": passphrase,
        **({} if purpose is None else {"purpose": purpose}),
        "value": value,
        **({} if expires_at is None else {"expiresAt": expires_at}),
        "random": random.hex(),
        "content": content.hex(),
        "token": text(seal_bytes(content, random, passphrase, purpose)),
    }


def negative(
    name, token, error="InvalidTokenError", *, passphrase=PASSPHRASE, purpose=None, now=None
):
    return {
        "name": name,
        "passphrase": passphrase,
        **({} if purpose is None else {"purpose": purpose}),
        **({} if now is None else {"now": now}),
        "token": token if isinstance(token, str) else text(token),
        "error": error,
    }


GRID = {
    "status": ["active", "pending"],
    "price": {"min": 20, "max": 150.5},
    "page": 3,
    "search": None,
    "inStock": True,
    "owner": UUID,
}

LIMITS = [0, 23, 24, 255, 256, 65535, 65536, 4294967295, 4294967296, MAX_INTEGER]
NEGATIVE_LIMITS = [-1, *(limit for n in LIMITS[2:-1:2] for limit in (-n, -n - 1)), -MAX_INTEGER]


def positives():
    return [
        positive("null", None),
        positive("true", True),
        positive("false", False),
        positive("integers", LIMITS + NEGATIVE_LIMITS),
        positive("floats", [1.5, -0.1, 1e300, 5e-324]),
        positive("float-above-integers", 2.0**53),
        positive("text", ["", "lamp", "ñ", "🔑", "a" * 24, "b" * 256]),
        positive("text-kept-as-is", ["\ufefflamp", "\x00", "e\u0301", "é", "\U0010ffff"]),
        positive(
            "uuids-fifty", [str(uuid.UUID(bytes=random_part(f"uuid {n}"))) for n in range(50)]
        ),
        positive("uuid-uppercase-stays-text", UUID.upper()),
        positive("uuid-lookalikes-stay-text", [UUID.replace("-", ""), f"{{{UUID}}}", f"{UUID}\n"]),
        positive("uuid-as-key-stays-text", {UUID: UUID}),
        positive("grid-filters", GRID),
        positive("empty-list-and-object", [[], {}]),
        positive(
            "keys-sorted",
            {"aa": 1, "b": 2, "": 3, "é": 4, "B": 5, "a": 6, "🔑": 7, "～a": 8, "k" * 24: 9},
        ),
        positive(
            "keys-special", {"__proto__": {"a": 1}, "constructor": 2, "10": 3, "9": 4, "0": 5}
        ),
        positive("nested-64", nested(64, 1)),
        positive("expiry", GRID, expires_at=EXPIRES_AT),
        positive("expiry-largest", 3, expires_at=MAX_EXPIRES_AT),
        positive("purpose", GRID, purpose="invoice"),
        positive(
            "expiry-and-purpose",
            {"page": 3, "id": UUID, "min": 1.5},
            purpose="invoice",
            expires_at=EXPIRES_AT,
            random=bytes(range(16)),
        ),
        positive("purpose-not-ascii", GRID, purpose="facturación"),
        positive("passphrase-not-ascii", GRID, passphrase=NOT_ASCII_PASSPHRASE),
        positive("uuid-inside-64-lists", inside_lists(64, UUID)),
        positive("passphrase-with-outer-spaces", 3, passphrase=UNTOUCHED_PASSPHRASE),
        positive("purpose-not-normalized", 3, purpose="cafe\u0301"),
        positive("float-negative-zero", -0.0),
        positive("expiry-one-byte", 3, expires_at=23),
    ]


# Contents under a genuine tag. The first item is the expiry; f6 is null.
MALFORMED = {
    "content-integer-long": "f6 1803",
    "content-integer-long-two-bytes": "f6 1900ff",
    "content-integer-long-four-bytes": "f6 1a0000ffff",
    "content-integer-long-eight-bytes": "f6 1b00000000ffffffff",
    "content-integer-too-large": "f6 1b0020000000000000",
    "content-integer-too-small": "f6 3b001fffffffffffff",
    "content-float-holding-integer": b"\xf6" + cbor2.dumps(3.0),
    "content-float-holding-largest-integer": b"\xf6" + cbor2.dumps(float(MAX_INTEGER)),
    "content-float-negative-zero": b"\xf6" + cbor2.dumps(-0.0),
    "content-float-half": b"\xf6" + cbor2.dumps(1.5, canonical=True),
    "content-float-single": "f6 fa3fc00000",
    "content-float-nan": "f6 fb7ff8000000000000",
    "content-float-infinity": "f6 fb7ff0000000000000",
    "content-keys-unsorted": b"\xf6" + cbor2.dumps({"b": 1, "a": 2}),
    "content-keys-sorted-as-text": b"\xf6" + cbor2.dumps({"aa": 1, "b": 2}),
    "content-key-repeated": "f6 a2 6161 01 6161 02",
    "content-key-integer": b"\xf6" + cbor2.dumps({1: 2}),
    "content-key-uuid-tag": b"\xf6" + cbor2.dumps({uuid.UUID(UUID): 1}),
    "content-uuid-as-text": b"\xf6" + cbor2.dumps(UUID),
    "content-uuid-short": "f6 d825 4f" + "00" * 15,
    "content-uuid-long-tag": "f6 d90025 50" + "00" * 16,
    "content-uuid-tag-over-text": b"\xf6" + cbor2.dumps(cbor2.CBORTag(37, "lamp")),
    "content-tag-unknown": b"\xf6" + cbor2.dumps(cbor2.CBORTag(1, 0)),
    "content-bytes": b"\xf6" + cbor2.dumps(b"\x00"),
    "content-undefined": b"\xf6" + cbor2.dumps(cbor2.undefined),
    "content-list-indefinite": "f6 9f 01 ff",
    "content-text-indefinite": "f6 7f 6161 ff",
    "content-reserved-length": "f6 1c",
    "content-text-long-length": "f6 7801 61",
    "content-text-not-utf-8": "f6 62 c328",
    "content-text-surrogate": "f6 63 eda080",
    "content-text-overlong": "f6 62 c1a1",
    "content-key-not-utf-8": "f6 a1 62 c328 01",
    "content-nested-65": b"\xf6" + cbor2.dumps(nested(64, [])),
    "content-list-cut": "f6 82 01",
    "content-object-without-last-value": "f6 a1 6161",
    "content-text-cut": "f6 62 61",
    "content-list-claims-2-53": "f6 9b0020000000000000",
    "content-object-claims-2-53": "f6 bb0020000000000000",
    "content-text-claims-2-64": "f6 7bffffffffffffffff",
    "content-bytes-left-over": "f6 03 00",
    "content-without-value": cbor2.dumps(EXPIRES_AT),
    "content-expiry-negative": "20 03",
    "content-expiry-float": cbor2.dumps(float(EXPIRES_AT)) + b"\x03",
    "content-expiry-long": b"\x1b" + EXPIRES_AT.to_bytes(8, "big") + b"\x03",
    "content-expiry-too-large": cbor2.dumps(MAX_EXPIRES_AT + 1) + b"\x03",
    "content-expiry-text": cbor2.dumps(str(EXPIRES_AT)) + b"\x03",
    "content-expiry-false": "f4 03",
    "content-negative-integer-long": "f6 3805",
    "content-list-long-count": "f6 980101",
    "content-object-long-count": "f6 b801616101",
    "content-simple-value": b"\xf6" + cbor2.dumps(cbor2.CBORSimpleValue(0)),
    "content-simple-value-two-bytes": b"\xf6" + cbor2.dumps(cbor2.CBORSimpleValue(32)),
    "content-uuid-long-length": "f6 d825 5810" + UUID.replace("-", ""),
    "content-text-above-unicode": "f6 64 f4908080",
    "content-text-ends-inside-character": "f6 62 61c3",
}


# What a lenient reader makes of the encodings that cbor2 does not write.
LENIENT = {
    "content-negative-integer-long": -6,
    "content-list-long-count": [1],
    "content-object-long-count": {"a": 1},
    "content-uuid-long-length": uuid.UUID(UUID),
}


def as_bytes(content):
    return content if isinstance(content, bytes) else bytes.fromhex(content)


def flipped(token, index, bit=0x01):
    return token[:index] + bytes([token[index] ^ bit]) + token[index + 1 :]


def negatives():
    for name, value in LENIENT.items():
        assert cbor2.loads(as_bytes(MALFORMED[name])[1:]) == value

    # 41 bytes, so its text has two unused bits and would take one "=".
    base_content = content_of({"page": 3})
    base = seal_bytes(base_content, random_part("base"))
    assert len(base) % 3 == 2
    base_text = text(base)
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
    loose = base_text[:-1] + alphabet[alphabet.index(base_text[-1]) + 1]
    assert base64.urlsafe_b64decode(loose + "=") == base
    mixed = text(seal_bytes(content_of("a" * 256), random_part("standard-alphabet")))
    standard = mixed.replace("-", "+").replace("_", "/")
    assert "+" in standard and "/" in standard

    invoice = seal_bytes(content_of(GRID), random_part("for-invoice"), purpose="invoice")
    expiring = seal_bytes(content_of(GRID, EXPIRES_AT), random_part("expiring"))
    expired_malformed = seal_bytes(
        cbor2.dumps(EXPIRES_AT) + bytes.fromhex("1803"), random_part("expired-malformed")
    )
    late = EXPIRES_AT + 1
    version = "VersionError"
    return [
        negative("version-bit-changed", flipped(base, 0, 0x10), version),
        negative("version-1", V1_TOKEN, version),
        negative("version-1-alone", bytes([0x10]), version),
        negative("reserved-bit-changed", flipped(base, 0)),
        negative(
            "reserved-bits-genuine", seal_bytes(base_content, random_part("reserved"), version=0x21)
        ),
        negative("random-bit-changed", flipped(base, 1)),
        negative("content-bit-changed", flipped(base, 17)),
        negative("tag-bit-changed", flipped(base, -1)),
        negative("cut-by-one-byte", base[:-1]),
        negative("one-byte-more", base + b"\x00"),
        negative("thirty-four-bytes", seal_bytes(b"\xf6", random_part("thirty-four-bytes"))),
        negative("version-byte-alone", bytes([VERSION])),
        negative("text-empty", ""),
        negative("text-padded", base_text + "="),
        negative("text-loose-final-bits", loose),
        negative("text-newline", base_text + "\n"),
        negative("text-standard-alphabet", standard),
        negative("text-length-1-modulo-4", base_text + "AA"),
        negative("passphrase-wrong", base, passphrase=OTHER_PASSPHRASE),
        negative("purpose-wrong", invoice, purpose="favorites"),
        negative("purpose-missing", invoice),
        negative("purpose-unexpected", base, purpose="invoice"),
        negative("expired-by-one-second", expiring, "ExpiredError", now=late),
        negative("expired-and-altered", flipped(expiring, -1), now=late),
        negative("expired-and-malformed", expired_malformed, now=late),
        *(
            negative(name, seal_bytes(as_bytes(content), random_part(name)))
            for name, content in MALFORMED.items()
        ),
    ]


def vector_json(vector):
    fields = ",\n".join(f"      {json.dumps(k)}: {json.dumps(v)}" for k, v in vector.items())
    return f"    {{\n{fields}\n    }}"


def section(name, vectors):
    names = [vector["name"] for vector in vectors]
    assert len(set(names)) == len(names)
    return f'  "{name}": [\n' + ",\n".join(map(vector_json, vectors)) + "\n  ]"


def main():
    parts = ['  "version": 2', section("positive", positives()), section("negative", negatives())]
    output = "{\n" + ",\n".join(parts) + "\n}\n"
    json.loads(output)
    Path(__file__).with_name("v2.json").write_text(output, encoding="ascii", newline="\n")


if __name__ == "__main__":
    main()
