# region errors
from lacre import ID_SET, LacreError, Mode, decode

# endregion
# isort: split
from collections.abc import Callable

from lacre import Keyring


def errors(keys: Keyring) -> Callable[[str], list[int] | None]:
    # region errors
    def open_favorites(token: str) -> list[int] | None:
        try:
            result = decode(
                token,
                codecs={"favorites": ID_SET},
                mode=Mode.SEAL,
                keys=keys,
                purpose="favorites",
            )
        except LacreError:
            return None
        return result.value

    # endregion
    return open_favorites
