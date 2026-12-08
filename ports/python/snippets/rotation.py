# region rotation
from lacre import keyring

# endregion
# isort: split
from lacre import StaticKeyring


def rotation(master_key_1: bytes, master_key_2: bytes) -> StaticKeyring:
    # region rotation
    keys = keyring(active=2, keys={1: master_key_1, 2: master_key_2})
    # endregion
    return keys
