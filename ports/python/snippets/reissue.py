# region reissue
from lacre import ID_SET, Mode, decode, encode

# endregion
# isort: split
from collections.abc import Callable

from lacre import Keyring


def reissue(keys: Keyring) -> Callable[[str], str]:
    # region reissue
    def current_token(token: str) -> str:
        result = decode(
            token,
            codecs={"favorites": ID_SET},
            mode=Mode.SEAL,
            keys=keys,
            purpose="favorites",
        )
        if result.key_id != keys.active_key_id:
            return encode(
                result.value,
                codec=ID_SET,
                mode=Mode.SEAL,
                keys=keys,
                purpose="favorites",
                expires_in=7 * 24 * 60 * 60,
            )
        return token

    # endregion
    return current_token
