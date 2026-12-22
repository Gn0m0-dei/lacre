from contextlib import suppress


def base_text(text: str) -> str:
    """Return the text itself, without the methods that a subclass changes."""
    return str.__str__(text)


def utf8(text: str) -> bytes | None:
    # Returning None drops the UnicodeEncodeError, which holds the whole text.
    with suppress(UnicodeEncodeError):
        return text.encode("utf-8")
    return None
