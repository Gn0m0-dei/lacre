# region expiry
from lacre import ID_SET, Mode, encode

# endregion
# isort: split
from lacre import Keyring


def expiry(keys: Keyring) -> str:
    # region expiry
    token = encode(
        [5, 12, 87],
        codec=ID_SET,
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
        expires_in=7 * 24 * 60 * 60,
    )
    # endregion
    return token
