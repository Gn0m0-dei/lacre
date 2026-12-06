import re


def exactly(message: str) -> str:
    return rf"\A{re.escape(message)}\Z"
