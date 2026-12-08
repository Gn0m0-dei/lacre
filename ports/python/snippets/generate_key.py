# region generate-key
import base64
import secrets

# endregion


def generate_key() -> str:
    # region generate-key
    master_key = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode()
    # endregion
    return master_key
