from lacre import Lacre, Opened


def expiry(lacre: Lacre) -> Opened:
    # region expiry
    token = lacre.seal({"invoice": 1042}, expires_in=7 * 24 * 60 * 60)

    opened = lacre.open(token)
    # endregion
    return opened
