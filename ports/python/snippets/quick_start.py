# region quick-start
import os

from lacre import Lacre

# endregion
# isort: split
from lacre import LacreValue


def quick_start() -> LacreValue:
    # region quick-start
    lacre = Lacre(os.environ["LACRE_PASSPHRASE"])

    token = lacre.seal(
        {
            "status": ["active", "pending"],
            "minPrice": 20,
            "search": "lamp",
            "page": 3,
        }
    )

    value = lacre.open(token).value
    # endregion
    return value
