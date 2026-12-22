# region generate-passphrase
import secrets

# endregion


def generate_passphrase() -> None:
    # region generate-passphrase
    print(secrets.token_urlsafe(32))
    # endregion
