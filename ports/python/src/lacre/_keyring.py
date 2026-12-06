from collections.abc import Mapping
from typing import Final, NoReturn, Self

from lacre._config import LACRE
from lacre._errors import UnknownKeyError
from lacre._model import KeyBytes

_KEY_IDS: Final = LACRE.keys
_MASTER_KEY_LENGTH: Final = LACRE.crypto.master_key_length
_MESSAGES: Final = LACRE.programming_error_messages


class StaticKeyring:
    """A snapshot keyring that serves both ``Keyring`` and ``AsyncKeyring``.

    It copies every master key when it is built, so later changes to the key map or
    to the key buffers change nothing, and a key left out of the map is revoked.
    It is immutable, its ``repr`` shows only the active key id, two keyrings are
    equal only if they are the same object, and it cannot be pickled.
    """

    __slots__ = ("_active_key_id", "_keys")

    _active_key_id: int
    _keys: Mapping[int, bytes]

    def __init__(self, *, active_key_id: int, keys: Mapping[int, KeyBytes]) -> None:
        owned = {
            checked_key_id(key_id): _owned_master_key(key)
            for key_id, key in keys.items()
        }
        active = checked_key_id(active_key_id)
        if active not in owned:
            raise ValueError(_MESSAGES.active_key_missing)
        object.__setattr__(self, "_active_key_id", active)
        object.__setattr__(self, "_keys", owned)

    @property
    def active_key_id(self) -> int:
        """The key id, from 0 to 255, that encode uses and writes in the token."""
        return self._active_key_id

    def resolve(self, key_id: int, /) -> bytes | None:
        """Return the master key for a key id, or None if the keyring lacks it."""
        return self._keys.get(key_id)

    async def aresolve(self, key_id: int, /) -> bytes | None:
        """Return exactly what ``resolve`` returns, as a coroutine."""
        return self.resolve(key_id)

    def __repr__(self) -> str:
        return f"{type(self).__name__}(active_key_id={self._active_key_id})"

    def __setattr__(self, name: str, value: object) -> NoReturn:
        raise AttributeError(_MESSAGES.immutable_keyring)

    def __delattr__(self, name: str) -> NoReturn:
        raise AttributeError(_MESSAGES.immutable_keyring)

    def __reduce__(self) -> NoReturn:
        raise TypeError(_MESSAGES.keyring_not_picklable)

    def __getstate__(self) -> NoReturn:
        raise TypeError(_MESSAGES.keyring_not_picklable)

    def __copy__(self) -> Self:
        return self

    def __deepcopy__(self, memo: dict[int, object]) -> Self:
        return self


def keyring(*, active: int, keys: Mapping[int, KeyBytes]) -> StaticKeyring:
    """Build a snapshot keyring from the active key id and a map of 32-byte keys.

    Raises ``TypeError`` for a key id that is not an ``int`` (``bool`` included) or a
    key that is not ``bytes``, ``bytearray`` or ``memoryview``, and ``ValueError``
    for a key id outside 0 to 255, a key that is not 32 bytes (a released
    ``memoryview`` included), or an active key id missing from the keys.
    """
    return StaticKeyring(active_key_id=active, keys=keys)


def checked_key_id(key_id: object) -> int:
    if isinstance(key_id, bool) or not isinstance(key_id, int):
        raise TypeError(_MESSAGES.key_ids_out_of_range)
    if not _KEY_IDS.min_key_id <= key_id <= _KEY_IDS.max_key_id:
        raise ValueError(_MESSAGES.key_ids_out_of_range)
    return key_id


def master_key(lookup: KeyBytes | None) -> bytes:
    if lookup is None:
        raise UnknownKeyError() from None
    return _owned_master_key(lookup)


def _owned_master_key(key: object) -> bytes:
    if not isinstance(key, KeyBytes):
        raise TypeError(_MESSAGES.master_key_length)
    try:
        owned = (
            key.tobytes() if isinstance(key, memoryview) else memoryview(key).tobytes()
        )
    except ValueError:
        raise ValueError(_MESSAGES.master_key_length) from None
    if len(owned) != _MASTER_KEY_LENGTH:
        raise ValueError(_MESSAGES.master_key_length)
    return owned
