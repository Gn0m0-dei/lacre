from typing import Final

from shared_cases import MASTER_KEY, SECOND_KEY

from lacre import keyring

KEYS: Final = keyring(active=1, keys={1: MASTER_KEY})
ROTATED_KEYS: Final = keyring(active=2, keys={1: MASTER_KEY, 2: SECOND_KEY})
