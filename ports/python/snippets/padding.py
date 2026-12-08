# region padding
from lacre import ID_SET, Mode, encode

# endregion
# isort: split
from lacre import Keyring


def padding(keys: Keyring) -> str:
    # region padding
    token = encode(
        [5, 12, 87],
        codec=ID_SET,
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
        pad=[64, 128, 256],
    )
    # endregion
    return token
