# region resolver
from lacre import AsyncKeyring

# endregion
# isort: split
from collections.abc import Awaitable, Callable


def resolver(
    load_master_key: Callable[[int], Awaitable[bytes | None]],
) -> AsyncKeyring:
    # region resolver
    class KeyStoreKeyring:
        active_key_id = 2

        async def aresolve(self, key_id: int, /) -> bytes | None:
            return await load_master_key(key_id)

    keys: AsyncKeyring = KeyStoreKeyring()
    # endregion
    return keys
