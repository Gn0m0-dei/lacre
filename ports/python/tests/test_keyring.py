import copy
import dataclasses
import inspect
import pickle
from array import array
from collections.abc import Callable, Mapping
from dataclasses import dataclass

import pytest
from patterns import exactly
from shared_cases import KEY_ID_TYPE_ERRORS, KEY_ID_VALUE_ERRORS

from lacre import AsyncKeyring, Keyring, StaticKeyring, keyring
from lacre._errors import UnknownKeyError
from lacre._keyring import master_key
from lacre._model import KeyBytes

MASTER_KEY = bytes.fromhex(
    "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
)
RETIRED_KEY = bytes.fromhex(
    "202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f"
)
PRINTABLE_KEY = b"lacre test key, never in a repr!"

KEY_IDS_MESSAGE = "lacre: key ids must be integers from 0 to 255"
MASTER_KEY_MESSAGE = "lacre: master keys must be 32 bytes"
ACTIVE_KEY_MESSAGE = "lacre: the active key must be in the keyring"
UNKNOWN_KEY_MESSAGE = "lacre: unknown key"
IMMUTABLE_MESSAGE = "lacre: keyrings are immutable"
NOT_PICKLABLE_MESSAGE = "lacre: keyrings hold master keys and cannot be pickled"

PUBLIC_ATTRIBUTES = ["active_key_id", "aresolve", "resolve"]

ACCEPTED_KEYS = [
    pytest.param(MASTER_KEY, id="spec-section4-bytes"),
    pytest.param(bytearray(MASTER_KEY), id="orchestrator-ruling5-bytearray"),
    pytest.param(memoryview(MASTER_KEY), id="orchestrator-ruling5-memoryview"),
    pytest.param(
        memoryview(MASTER_KEY).cast("Q"),
        id="orchestrator-ruling5-memoryview-of-four-8-byte-items",
    ),
    pytest.param(
        memoryview(b"\xff\xff" + MASTER_KEY)[2:],
        id="orchestrator-ruling5-memoryview-slice",
    ),
]

WRONG_LENGTH_KEYS = [
    pytest.param(b"", id="spec-section9.1-empty"),
    pytest.param(MASTER_KEY[:31], id="spec-section9.1-31-bytes"),
    pytest.param(MASTER_KEY + b"\x00", id="spec-section9.1-33-bytes"),
    pytest.param(bytearray(MASTER_KEY[:16]), id="spec-section9.1-16-byte-bytearray"),
    pytest.param(
        memoryview(bytes(256)).cast("Q"),
        id="orchestrator-ruling5-32-items-of-8-bytes-are-256-bytes",
    ),
]

WRONG_TYPE_KEYS = [
    pytest.param("0" * 32, id="orchestrator-ruling1-text"),
    pytest.param(list(MASTER_KEY), id="orchestrator-ruling1-list-of-ints"),
    pytest.param(32, id="orchestrator-ruling1-int"),
    pytest.param(array("B", MASTER_KEY), id="orchestrator-ruling5-other-buffer-type"),
]

KEY_ID_BOUNDS = [
    pytest.param(0, id="spec-section4-lowest-key-id"),
    pytest.param(255, id="spec-section4-highest-key-id"),
]

MISSING_ACTIVE_KEYS = [
    pytest.param(2, {1: MASTER_KEY}, id="spec-section9.1-active-not-in-keys"),
    pytest.param(0, {}, id="spec-section9.1-no-keys"),
]

RESOLVED_KEY_IDS = [
    pytest.param(1, id="spec-section4-active"),
    pytest.param(0, id="spec-section4-retired"),
    pytest.param(7, id="spec-section4-revoked"),
]

REBOUND_ATTRIBUTES = [
    pytest.param("active_key_id", id="orchestrator-ruling6-read-only-property"),
    pytest.param("_active_key_id", id="orchestrator-ruling6-slot-active-key-id"),
    pytest.param("_keys", id="orchestrator-ruling6-slot-key-map"),
    pytest.param("keys", id="orchestrator-ruling6-no-new-attribute"),
    pytest.param("resolve", id="orchestrator-ruling6-no-method-override"),
]

INTROSPECTIONS = [
    pytest.param(dataclasses.asdict, id="review-important1-asdict"),
    pytest.param(dataclasses.astuple, id="review-important1-astuple"),
    pytest.param(dataclasses.fields, id="orchestrator-ruling6-fields"),
    pytest.param(vars, id="orchestrator-ruling6-no-instance-dict"),
]

PICKLE_PROTOCOLS = [
    pytest.param(protocol, id=f"orchestrator-ruling6-pickle-protocol-{protocol}")
    for protocol in range(pickle.HIGHEST_PROTOCOL + 1)
]


class SpoofedBytes(bytes):
    def __bytes__(self) -> bytes:
        return bytes(len(self))


class SpoofedBytearray(bytearray):
    def __bytes__(self) -> bytes:
        return bytes(len(self))


SPOOFED_KEYS = [
    pytest.param(
        SpoofedBytes(MASTER_KEY), id="orchestrator-ruling5-bytes-subclass-buffer"
    ),
    pytest.param(
        SpoofedBytearray(MASTER_KEY),
        id="orchestrator-ruling5-bytearray-subclass-buffer",
    ),
]


@dataclass(frozen=True)
class DatabaseKeyring:
    active_key_id: int
    rows: Mapping[int, bytearray]

    def resolve(self, key_id: int, /) -> bytearray | None:
        return self.rows.get(key_id)


@dataclass(frozen=True)
class RemoteKeyring:
    active_key_id: int
    rows: Mapping[int, bytes]

    async def aresolve(self, key_id: int, /) -> memoryview | None:
        row = self.rows.get(key_id)
        return None if row is None else memoryview(row)


def _two_key_ring() -> StaticKeyring:
    return keyring(active=1, keys={0: RETIRED_KEY, 1: MASTER_KEY})


def _released_view() -> memoryview:
    view = memoryview(bytearray(MASTER_KEY))
    view.release()
    return view


def test_keyring_resolves_the_active_and_retired_keys() -> None:
    ring = _two_key_ring()
    assert ring.active_key_id == 1
    assert ring.resolve(1) == MASTER_KEY
    assert ring.resolve(0) == RETIRED_KEY


def test_keyring_built_without_a_key_revokes_it() -> None:
    assert _two_key_ring().resolve(7) is None


@pytest.mark.parametrize("key", ACCEPTED_KEYS)
def test_keyring_keeps_an_immutable_copy_of_each_accepted_key(key: KeyBytes) -> None:
    resolved = keyring(active=1, keys={1: key}).resolve(1)
    assert type(resolved) is bytes
    assert resolved == MASTER_KEY


@pytest.mark.parametrize("key_id", KEY_ID_BOUNDS)
def test_keyring_accepts_the_key_id_bounds(key_id: int) -> None:
    ring = keyring(active=key_id, keys={key_id: MASTER_KEY})
    assert ring.active_key_id == key_id
    assert ring.resolve(key_id) == MASTER_KEY


def test_mutating_the_source_bytearray_after_building_has_no_effect() -> None:
    source = bytearray(MASTER_KEY)
    ring = keyring(active=1, keys={1: source})
    source[0] ^= 0xFF
    source[-1] ^= 0xFF
    assert ring.resolve(1) == MASTER_KEY


def test_mutating_the_buffer_behind_a_memoryview_has_no_effect() -> None:
    source = bytearray(MASTER_KEY)
    ring = keyring(active=1, keys={1: memoryview(source)})
    source[:] = bytes(len(source))
    assert ring.resolve(1) == MASTER_KEY


def test_changing_the_key_map_after_building_has_no_effect() -> None:
    keys: dict[int, KeyBytes] = {0: RETIRED_KEY, 1: MASTER_KEY}
    ring = keyring(active=1, keys=keys)
    keys[2] = PRINTABLE_KEY
    keys[1] = RETIRED_KEY
    del keys[0]
    assert ring.resolve(0) == RETIRED_KEY
    assert ring.resolve(1) == MASTER_KEY
    assert ring.resolve(2) is None


@pytest.mark.parametrize("key_id", RESOLVED_KEY_IDS)
async def test_aresolve_returns_what_resolve_returns(key_id: int) -> None:
    ring = _two_key_ring()
    assert await ring.aresolve(key_id) == ring.resolve(key_id)


def test_aresolve_is_a_coroutine_function() -> None:
    assert inspect.iscoroutinefunction(StaticKeyring.aresolve)


def test_static_keyring_satisfies_both_keyring_protocols() -> None:
    sync_ring: Keyring = _two_key_ring()
    async_ring: AsyncKeyring = _two_key_ring()
    assert sync_ring.active_key_id == async_ring.active_key_id == 1


def test_static_keyring_constructor_validates_like_the_helper() -> None:
    ring = StaticKeyring(active_key_id=1, keys={1: bytearray(MASTER_KEY)})
    assert ring.resolve(1) == MASTER_KEY
    with pytest.raises(ValueError, match=exactly(ACTIVE_KEY_MESSAGE)):
        StaticKeyring(active_key_id=2, keys={1: MASTER_KEY})


@pytest.mark.parametrize("key_id", KEY_ID_TYPE_ERRORS)
def test_keyring_rejects_a_non_int_key_id_in_the_keys(key_id: int) -> None:
    with pytest.raises(TypeError, match=exactly(KEY_IDS_MESSAGE)):
        keyring(active=0, keys={key_id: MASTER_KEY})


@pytest.mark.parametrize("key_id", KEY_ID_VALUE_ERRORS)
def test_keyring_rejects_an_out_of_range_key_id_in_the_keys(key_id: int) -> None:
    with pytest.raises(ValueError, match=exactly(KEY_IDS_MESSAGE)):
        keyring(active=0, keys={0: MASTER_KEY, key_id: MASTER_KEY})


@pytest.mark.parametrize("active", KEY_ID_TYPE_ERRORS)
def test_keyring_rejects_a_non_int_active_key_id(active: int) -> None:
    with pytest.raises(TypeError, match=exactly(KEY_IDS_MESSAGE)):
        keyring(active=active, keys={0: RETIRED_KEY, 1: MASTER_KEY})


@pytest.mark.parametrize("active", KEY_ID_VALUE_ERRORS)
def test_keyring_rejects_an_out_of_range_active_key_id(active: int) -> None:
    with pytest.raises(ValueError, match=exactly(KEY_IDS_MESSAGE)):
        keyring(active=active, keys={0: MASTER_KEY})


@pytest.mark.parametrize(("active", "keys"), MISSING_ACTIVE_KEYS)
def test_keyring_rejects_an_active_key_id_missing_from_the_keys(
    active: int, keys: Mapping[int, KeyBytes]
) -> None:
    with pytest.raises(ValueError, match=exactly(ACTIVE_KEY_MESSAGE)):
        keyring(active=active, keys=keys)


@pytest.mark.parametrize("key", WRONG_LENGTH_KEYS)
def test_keyring_rejects_a_key_that_is_not_32_bytes(key: KeyBytes) -> None:
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)):
        keyring(active=1, keys={1: key})


@pytest.mark.parametrize("key", WRONG_TYPE_KEYS)
def test_keyring_rejects_a_key_that_is_not_bytes_like(key: KeyBytes) -> None:
    with pytest.raises(TypeError, match=exactly(MASTER_KEY_MESSAGE)):
        keyring(active=1, keys={1: key})


def test_keyring_repr_shows_only_the_active_key_id() -> None:
    assert repr(_two_key_ring()) == "StaticKeyring(active_key_id=1)"


def test_keyring_repr_and_str_never_show_key_bytes() -> None:
    ring = keyring(active=1, keys={1: PRINTABLE_KEY})
    for text in (repr(ring), str(ring), f"{ring!r}", format(ring)):
        assert PRINTABLE_KEY.decode("ascii") not in text
        assert PRINTABLE_KEY.hex() not in text
        assert repr(PRINTABLE_KEY) not in text
        assert str(list(PRINTABLE_KEY)) not in text


def test_keyring_equality_is_identity_never_key_contents() -> None:
    ring = keyring(active=1, keys={1: MASTER_KEY})
    twin = keyring(active=1, keys={1: MASTER_KEY})
    assert ring == ring
    assert ring != twin
    assert len({ring, twin}) == len([ring, twin])


def test_keyring_exposes_only_the_protocol_members() -> None:
    ring = _two_key_ring()
    public = sorted(name for name in dir(ring) if not name.startswith("_"))
    assert public == PUBLIC_ATTRIBUTES


@pytest.mark.parametrize("attribute", REBOUND_ATTRIBUTES)
def test_keyring_attributes_cannot_be_assigned_or_deleted(attribute: str) -> None:
    ring = _two_key_ring()
    with pytest.raises(AttributeError, match=exactly(IMMUTABLE_MESSAGE)):
        setattr(ring, attribute, {})
    with pytest.raises(AttributeError, match=exactly(IMMUTABLE_MESSAGE)):
        delattr(ring, attribute)
    assert ring.active_key_id == 1
    assert ring.resolve(1) == MASTER_KEY


def test_keyring_is_not_a_dataclass() -> None:
    assert not dataclasses.is_dataclass(_two_key_ring())


@pytest.mark.parametrize("introspect", INTROSPECTIONS)
def test_keyring_refuses_introspection_that_would_expose_keys(
    introspect: Callable[[object], object],
) -> None:
    with pytest.raises(TypeError):
        introspect(_two_key_ring())


@pytest.mark.parametrize("protocol", PICKLE_PROTOCOLS)
def test_keyring_cannot_be_pickled(protocol: int) -> None:
    with pytest.raises(TypeError, match=exactly(NOT_PICKLABLE_MESSAGE)):
        pickle.dumps(_two_key_ring(), protocol=protocol)


def test_keyring_copy_is_the_same_keyring() -> None:
    ring = _two_key_ring()
    assert copy.copy(ring) is ring


def test_keyring_refuses_to_give_its_state() -> None:
    with pytest.raises(TypeError, match=exactly(NOT_PICKLABLE_MESSAGE)):
        _two_key_ring().__getstate__()


def test_keyring_deep_copy_is_the_same_keyring() -> None:
    ring = _two_key_ring()
    assert copy.deepcopy(ring) is ring
    assert copy.deepcopy({"keys": ring})["keys"] is ring


def test_keyring_rejects_a_released_memoryview_key() -> None:
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)) as raised:
        keyring(active=1, keys={1: _released_view()})
    assert raised.value.__cause__ is None
    assert raised.value.__suppress_context__


@pytest.mark.parametrize("key", ACCEPTED_KEYS)
def test_master_key_returns_an_immutable_copy_of_a_32_byte_lookup(
    key: KeyBytes,
) -> None:
    owned = master_key(key)
    assert type(owned) is bytes
    assert owned == MASTER_KEY


@pytest.mark.parametrize("key", SPOOFED_KEYS)
def test_keyring_copies_the_buffer_never_dunder_bytes(key: KeyBytes) -> None:
    resolved = keyring(active=1, keys={1: key}).resolve(1)
    assert type(resolved) is bytes
    assert resolved == MASTER_KEY


@pytest.mark.parametrize("key", SPOOFED_KEYS)
def test_master_key_copies_the_buffer_never_dunder_bytes(key: KeyBytes) -> None:
    owned = master_key(key)
    assert type(owned) is bytes
    assert owned == MASTER_KEY


def test_master_key_copy_survives_mutation_of_the_lookup() -> None:
    lookup = bytearray(MASTER_KEY)
    owned = master_key(lookup)
    lookup[:] = bytes(len(lookup))
    assert owned == MASTER_KEY


def test_master_key_reports_a_missing_lookup_as_unknown_key() -> None:
    with pytest.raises(UnknownKeyError) as raised:
        master_key(None)
    assert str(raised.value) == UNKNOWN_KEY_MESSAGE
    assert raised.value.__cause__ is None
    assert raised.value.__context__ is None


@pytest.mark.parametrize("key", WRONG_LENGTH_KEYS)
def test_master_key_rejects_a_lookup_that_is_not_32_bytes(key: KeyBytes) -> None:
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)):
        master_key(key)


def test_master_key_rejects_a_released_memoryview_lookup() -> None:
    with pytest.raises(ValueError, match=exactly(MASTER_KEY_MESSAGE)) as raised:
        master_key(_released_view())
    assert raised.value.__cause__ is None
    assert raised.value.__suppress_context__


@pytest.mark.parametrize("key", WRONG_TYPE_KEYS)
def test_master_key_rejects_a_lookup_that_is_not_bytes_like(key: KeyBytes) -> None:
    with pytest.raises(TypeError, match=exactly(MASTER_KEY_MESSAGE)):
        master_key(key)


def test_application_sync_keyring_satisfies_the_keyring_protocol() -> None:
    ring: Keyring = DatabaseKeyring(active_key_id=1, rows={1: bytearray(MASTER_KEY)})
    assert master_key(ring.resolve(ring.active_key_id)) == MASTER_KEY
    with pytest.raises(UnknownKeyError):
        master_key(ring.resolve(2))


async def test_application_async_keyring_satisfies_the_async_protocol() -> None:
    ring: AsyncKeyring = RemoteKeyring(active_key_id=1, rows={1: MASTER_KEY})
    assert master_key(await ring.aresolve(ring.active_key_id)) == MASTER_KEY
    with pytest.raises(UnknownKeyError):
        master_key(await ring.aresolve(2))
