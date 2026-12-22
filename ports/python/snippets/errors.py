# region errors
from lacre import ExpiredError, LacreError

# endregion
# isort: split
from lacre import Lacre, LacreValue


def errors(lacre: Lacre, token: str) -> tuple[int, LacreValue]:
    # region errors
    try:
        status, body = 200, lacre.open(token).value
    except ExpiredError:
        status, body = 410, "This link has expired"
    except LacreError:
        status, body = 404, "Not found"
    # endregion
    return status, body
