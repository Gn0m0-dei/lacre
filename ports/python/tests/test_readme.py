import base64
import re
import subprocess
import sys
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

import pytest
from shared_cases import MASTER_KEY

README_PATH: Final = Path(__file__).parent.joinpath("..", "README.md")
FENCE: Final = "```"
HEADING_PREFIX: Final = "## "
PYTHON: Final = "python"
SHELL: Final = "sh"
FENCE_LANGUAGES: Final = [PYTHON, SHELL]
NON_SLUG_CHARACTERS: Final = re.compile(r"[^a-z0-9]+")
SLUG_SEPARATOR: Final = "-"

INTERPRETER_FLAGS: Final = ("-I", "-X", "dev", "-W", "error")
CODE_FLAG: Final = "-c"
SCRIPT_NAME: Final = "readme_example.py"
SCRIPT_ENCODING: Final = "utf-8"
TIMEOUT_SECONDS: Final = 60
SUCCESS: Final = 0
PART_SEPARATOR: Final = "\n\n"

KEY_VARIABLE: Final = "LACRE_MASTER_KEY"
KEY_LOADING: Final = f'os.environ["{KEY_VARIABLE}"]'
QUICK_START: Final = "quick-start-1"
KEY_GENERATION_PREFIX: Final = 'python -c "'
KEY_GENERATION_SUFFIX: Final = '"'
GENERATED_KEY: Final = re.compile(r"\A[A-Za-z0-9_-]{43}\n\Z")
MASTER_KEY_BYTES: Final = 32
BASE64_QUANTUM: Final = 4

PRINTABLE_KEY: Final = b"lacre-readme-example-key-32bytes"
UNPADDED: Final = "="
NON_ASCII_CHARACTER: Final = "é"
EXTRA_KEY_CHARACTERS: Final = "AA"
EXTRA_KEY_BYTE: Final = b"!"
MASTER_KEY_LENGTH_ERROR: Final = "ValueError: lacre: master keys must be 32 bytes"


def _base64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip(UNPADDED)


def _base64url_bytes(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + UNPADDED * (-len(text) % BASE64_QUANTUM))


@dataclass(frozen=True, kw_only=True)
class FencedBlock:
    name: str
    language: str
    text: str


@dataclass(frozen=True, kw_only=True)
class Example:
    after_quick_start: bool
    prelude: str = ""
    epilogue: str = ""


@dataclass(frozen=True, kw_only=True)
class BadKey:
    text: str | None
    key: bytes | None
    error: str


@dataclass(frozen=True, kw_only=True)
class Run:
    exit_code: int
    stdout: str
    stderr: str


QUICK_START_CLAIMS: Final = """\
from lacre import TamperedError

assert result.value == [5, 12, 87]
assert result.codec == "favorites"
assert result.key_id == 1
assert result.expires_at is None
for other_mode, other_purpose in ((Mode.SIGN, "favorites"), (Mode.SEAL, "orders")):
    try:
        decode(
            token,
            codecs={"favorites": ID_SET},
            mode=other_mode,
            keys=keys,
            purpose=other_purpose,
        )
    except TamperedError:
        continue
    raise AssertionError((other_mode, other_purpose))
"""

SEALED_TOKEN_KEPT: Final = """\
sealed_token = token
"""

SIGN_CLAIMS: Final = """\
def token_bytes(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


assert result.value == [5, 12, 87]
assert len(token_bytes(sealed_token)) - len(token_bytes(token)) == 12
"""

EXPIRY_CLAIMS: Final = """\
import datetime

assert result.value == [5, 12, 87]
assert result.expires_at is not None
assert result.expires_at.utcoffset() == datetime.timedelta(0)
"""

ASYNC_CLAIMS: Final = """\
assert asyncio.run(favorites_round_trip(Mode.SEAL)) == [5, 12, 87]
"""

ROTATION_KEYS: Final = """\
import secrets

master_key_1 = master_key
master_key_2 = secrets.token_bytes(32)
"""

ROTATION_CLAIMS: Final = """\
migrated = current_token(token)
assert migrated != token
assert current_token(migrated) == migrated
"""

KEY_STORE: Final = """\
async def load_master_key(key_id: int) -> bytes | None:
    return master_key if key_id == 2 else None
"""

KEY_STORE_CLAIMS: Final = """\
import asyncio

from lacre import adecode, aencode


async def store_round_trip() -> None:
    issued = await aencode(
        [5, 12, 87],
        codec=ID_SET,
        mode=Mode.SEAL,
        keys=store_keys,
        purpose="favorites",
    )
    result = await adecode(
        issued,
        codecs={"favorites": ID_SET},
        mode=Mode.SEAL,
        keys=store_keys,
        purpose="favorites",
    )
    assert result.value == [5, 12, 87]
    assert result.key_id == 2


asyncio.run(store_round_trip())
"""

LEGACY_TOKEN: Final = """\
from lacre import BYTES


def parse_legacy_favorites(payload: bytes) -> list[int]:
    return list(payload)


token = encode(
    bytes([5, 12, 87]),
    codec=BYTES,
    mode=Mode.SEAL,
    keys=keys,
    purpose="favorites",
)
"""

LEGACY_CLAIMS: Final = """\
assert result.codec == "legacy"
assert favorites == [5, 12, 87]
"""

CURSOR_CLAIMS: Final = """\
import secrets

from lacre import Mode, decode, encode, keyring

cursor_keys = keyring(active=1, keys={1: secrets.token_bytes(32)})
issued = encode(
    Cursor(42), codec=CURSOR, mode=Mode.SEAL, keys=cursor_keys, purpose="cursor"
)
result = decode(
    issued,
    codecs={"cursor": CURSOR},
    mode=Mode.SEAL,
    keys=cursor_keys,
    purpose="cursor",
)
assert result.value == Cursor(42)
"""

ERRORS_CLAIMS: Final = """\
assert open_favorites(token) == [5, 12, 87]
assert open_favorites(token[:-1]) is None
"""

EXAMPLES: Final[Mapping[str, Example]] = {
    QUICK_START: Example(after_quick_start=False, epilogue=QUICK_START_CLAIMS),
    "quick-start-2": Example(
        after_quick_start=True, prelude=SEALED_TOKEN_KEPT, epilogue=SIGN_CLAIMS
    ),
    "expiry-and-padding-1": Example(after_quick_start=True, epilogue=EXPIRY_CLAIMS),
    "async-1": Example(after_quick_start=True, epilogue=ASYNC_CLAIMS),
    "keys-and-rotation-1": Example(
        after_quick_start=True, prelude=ROTATION_KEYS, epilogue=ROTATION_CLAIMS
    ),
    "keys-and-rotation-2": Example(
        after_quick_start=True, prelude=KEY_STORE, epilogue=KEY_STORE_CLAIMS
    ),
    "several-codecs-in-one-decode-1": Example(
        after_quick_start=True, prelude=LEGACY_TOKEN, epilogue=LEGACY_CLAIMS
    ),
    "writing-a-codec-1": Example(after_quick_start=False, epilogue=CURSOR_CLAIMS),
    "errors-1": Example(after_quick_start=True, epilogue=ERRORS_CLAIMS),
}

BAD_KEYS = [
    pytest.param(
        BadKey(text=None, key=None, error=f"KeyError: '{KEY_VARIABLE}'"),
        id="review-final-important2-unset",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY) + EXTRA_KEY_CHARACTERS,
            key=PRINTABLE_KEY,
            error="binascii.Error: ",
        ),
        id="review-final-important2-length-1-mod-4",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY[:-1]),
            key=PRINTABLE_KEY[:-1],
            error=MASTER_KEY_LENGTH_ERROR,
        ),
        id="review-final-important2-31-bytes",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY + EXTRA_KEY_BYTE),
            key=PRINTABLE_KEY + EXTRA_KEY_BYTE,
            error=MASTER_KEY_LENGTH_ERROR,
        ),
        id="review-final-important2-33-bytes",
    ),
    pytest.param(
        BadKey(
            text=_base64url(PRINTABLE_KEY)[:-1] + NON_ASCII_CHARACTER,
            key=PRINTABLE_KEY,
            error="ValueError: ",
        ),
        id="review-final-important2-non-ascii",
    ),
]


def _slug(heading: str) -> str:
    return NON_SLUG_CHARACTERS.sub(SLUG_SEPARATOR, heading.lower()).strip(
        SLUG_SEPARATOR
    )


def _fenced_blocks(markdown: str) -> list[FencedBlock]:
    blocks: list[FencedBlock] = []
    counts: dict[tuple[str, str], int] = {}
    heading = ""
    language: str | None = None
    start = 0
    lines: list[str] = []
    for number, line in enumerate(markdown.splitlines(), start=1):
        if language is None:
            if line.startswith(HEADING_PREFIX):
                heading = _slug(line.removeprefix(HEADING_PREFIX))
            elif line.startswith(FENCE):
                language, start, lines = line.removeprefix(FENCE), number, []
        elif line == FENCE:
            count = counts.get((heading, language), 0) + 1
            counts[(heading, language)] = count
            blocks.append(
                FencedBlock(
                    name=f"{heading}{SLUG_SEPARATOR}{count}",
                    language=language,
                    text="\n".join(lines) + "\n",
                )
            )
            language = None
        else:
            lines.append(line)
    if language is not None:
        raise ValueError(f"{README_PATH} ends inside the fence opened at line {start}")
    return blocks


README: Final = README_PATH.read_text(encoding="utf-8")
README_BLOCKS: Final = _fenced_blocks(README)
PYTHON_BLOCKS: Final = {
    block.name: block for block in README_BLOCKS if block.language == PYTHON
}


def _key_forms(bad_key: BadKey) -> list[str]:
    forms = [] if bad_key.text is None else [bad_key.text, ascii(bad_key.text)[1:-1]]
    if bad_key.key is not None:
        forms += [
            bad_key.key.hex(),
            bad_key.key.hex().upper(),
            _base64url(bad_key.key),
            base64.b64encode(bad_key.key).decode("ascii").rstrip(UNPADDED),
            bad_key.key.decode("latin-1"),
            repr(bad_key.key)[2:-1],
        ]
    return forms


def _script(name: str) -> str:
    example = EXAMPLES[name]
    parts = [
        PYTHON_BLOCKS[QUICK_START].text if example.after_quick_start else "",
        example.prelude,
        PYTHON_BLOCKS[name].text,
        example.epilogue,
    ]
    return PART_SEPARATOR.join(part for part in parts if part)


def _run(arguments: Sequence[str], master_key_text: str | None) -> Run:
    environment = {} if master_key_text is None else {KEY_VARIABLE: master_key_text}
    completed = subprocess.run(
        [sys.executable, *INTERPRETER_FLAGS, *arguments],
        env=environment,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        encoding=SCRIPT_ENCODING,
        timeout=TIMEOUT_SECONDS,
        check=False,
    )
    return Run(
        exit_code=completed.returncode,
        stdout=completed.stdout,
        stderr=completed.stderr,
    )


def _run_script(script: str, directory: Path, master_key_text: str | None) -> Run:
    path = directory.joinpath(SCRIPT_NAME)
    path.write_text(script, encoding=SCRIPT_ENCODING)
    return _run([str(path)], master_key_text)


def _key_generation_code() -> list[str]:
    return [
        line.removeprefix(KEY_GENERATION_PREFIX).removesuffix(KEY_GENERATION_SUFFIX)
        for block in README_BLOCKS
        if block.language == SHELL
        for line in block.text.splitlines()
        if line.startswith(KEY_GENERATION_PREFIX)
        and line.endswith(KEY_GENERATION_SUFFIX)
    ]


def test_every_fence_of_the_readme_carries_a_pinned_language() -> None:
    assert sorted({block.language for block in README_BLOCKS}) == FENCE_LANGUAGES


def test_every_fence_of_the_readme_starts_at_the_first_column() -> None:
    misplaced = [
        line
        for line in README.splitlines()
        if FENCE in line and not line.startswith(FENCE)
    ]
    assert misplaced == []


def test_every_python_block_of_the_readme_is_pinned() -> None:
    assert sorted(PYTHON_BLOCKS) == sorted(EXAMPLES)


def test_only_the_quick_start_loads_the_key_from_the_environment() -> None:
    loading = [
        name for name, block in PYTHON_BLOCKS.items() if KEY_LOADING in block.text
    ]
    assert loading == [QUICK_START]


@pytest.mark.parametrize(
    "name",
    [pytest.param(name, id=f"review-final-important2-{name}") for name in EXAMPLES],
)
def test_python_block_runs_in_an_isolated_interpreter_without_output(
    name: str, tmp_path: Path
) -> None:
    run = _run_script(_script(name), tmp_path, _base64url(MASTER_KEY))
    assert run == Run(exit_code=SUCCESS, stdout="", stderr="")


@pytest.mark.parametrize("bad_key", BAD_KEYS)
def test_key_loading_block_fails_on_a_bad_key_without_writing_the_key(
    bad_key: BadKey, tmp_path: Path
) -> None:
    run = _run_script(PYTHON_BLOCKS[QUICK_START].text, tmp_path, bad_key.text)
    assert run.exit_code != SUCCESS
    assert run.stdout == ""
    assert run.stderr.splitlines()[-1].startswith(bad_key.error)
    output = run.stdout + run.stderr
    assert [form for form in _key_forms(bad_key) if form in output] == []


def test_key_generation_line_prints_a_key_that_the_quick_start_loads(
    tmp_path: Path,
) -> None:
    [code] = _key_generation_code()
    generated = _run([CODE_FLAG, code], None)
    assert (generated.exit_code, generated.stderr) == (SUCCESS, "")
    assert GENERATED_KEY.match(generated.stdout)
    key_text = generated.stdout.strip()
    assert len(_base64url_bytes(key_text)) == MASTER_KEY_BYTES
    run = _run_script(PYTHON_BLOCKS[QUICK_START].text, tmp_path, key_text)
    assert run == Run(exit_code=SUCCESS, stdout="", stderr="")
