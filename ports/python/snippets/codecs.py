# region codecs
from collections.abc import Mapping
from typing import Never

from lacre import BYTES, ID_SET, Codec, Mode, decode

# endregion
# isort: split
from collections.abc import Callable

from lacre import Keyring


def codecs(
    keys: Keyring,
    token: str,
    parse_legacy_favorites: Callable[[bytes], list[int]],
) -> tuple[str, list[int]]:
    # region codecs
    allowed_codecs: Mapping[str, Codec[Never, list[int] | bytes]] = {
        "favorites": ID_SET,
        "legacy": BYTES,
    }

    result = decode(
        token,
        codecs=allowed_codecs,
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
    )
    if isinstance(result.value, bytes):
        favorites = parse_legacy_favorites(result.value)
    else:
        favorites = result.value
    # endregion
    return result.codec, favorites
