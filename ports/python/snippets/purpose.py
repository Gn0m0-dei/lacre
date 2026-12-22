from lacre import Lacre, LacreValue


def purpose(lacre: Lacre) -> tuple[str, LacreValue]:
    # region purpose
    token = lacre.seal({"invoice": 1042}, purpose="invoice")

    value = lacre.open(token, purpose="invoice").value
    # endregion
    return token, value
