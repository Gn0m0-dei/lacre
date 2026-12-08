# region quick-start
import base64
import os

from lacre import ID_SET, Mode, decode, encode, keyring

# endregion
# isort: split
from lacre import Decoded


def quick_start() -> Decoded[list[int]]:
    # region quick-start
    encoded_key = os.environ["LACRE_MASTER_KEY"]
    master_key = base64.urlsafe_b64decode(encoded_key + "=" * (-len(encoded_key) % 4))
    keys = keyring(active=1, keys={1: master_key})

    token = encode(
        [5, 12, 87],
        codec=ID_SET,
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
    )

    result = decode(
        token,
        codecs={"favorites": ID_SET},
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
    )
    # endregion
    return result
