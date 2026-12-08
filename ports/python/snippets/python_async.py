# region python-async
from lacre import ID_SET, Mode, adecode, aencode

# endregion
# isort: split
from lacre import AsyncKeyring


async def python_async(keys: AsyncKeyring) -> list[int]:
    # region python-async
    token = await aencode(
        [5, 12, 87],
        codec=ID_SET,
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
    )

    result = await adecode(
        token,
        codecs={"favorites": ID_SET},
        mode=Mode.SEAL,
        keys=keys,
        purpose="favorites",
    )
    # endregion
    return result.value
