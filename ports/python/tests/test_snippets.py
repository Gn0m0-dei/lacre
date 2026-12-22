import re
import time
from datetime import UTC, datetime, timedelta
from typing import Final

import pytest
from shared_cases import PASSPHRASE

from lacre import InvalidTokenError, Lacre
from snippets.errors import errors
from snippets.expiry import expiry
from snippets.generate_passphrase import generate_passphrase
from snippets.purpose import purpose
from snippets.quick_start import quick_start

PASSPHRASE_VARIABLE: Final = "LACRE_PASSPHRASE"
GENERATED_PASSPHRASE: Final = re.compile(r"\A[A-Za-z0-9_-]{43}\Z")
FIXED_NOW: Final = datetime(2026, 12, 8, 12, tzinfo=UTC)
MINUTE: Final = timedelta(minutes=1)
NANOSECONDS_PER_SECOND: Final = 1_000_000_000


def _set_clock(monkeypatch: pytest.MonkeyPatch, now: datetime) -> None:
    nanoseconds = int(now.timestamp()) * NANOSECONDS_PER_SECOND
    monkeypatch.setattr(time, "time_ns", lambda: nanoseconds)


def test_generate_passphrase_prints_a_new_text_that_lacre_accepts(
    capsys: pytest.CaptureFixture[str],
) -> None:
    generate_passphrase()
    generate_passphrase()
    passphrase, another = capsys.readouterr().out.splitlines()
    assert GENERATED_PASSPHRASE.match(passphrase)
    assert another != passphrase
    lacre = Lacre(passphrase)
    assert lacre.open(lacre.seal(1)).value == 1


def test_quick_start_seals_the_filters_and_opens_them(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(PASSPHRASE_VARIABLE, PASSPHRASE)
    assert quick_start() == {
        "status": ["active", "pending"],
        "minPrice": 20,
        "search": "lamp",
        "page": 3,
    }


def test_quick_start_names_the_variable_that_is_not_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv(PASSPHRASE_VARIABLE, raising=False)
    with pytest.raises(KeyError, match=PASSPHRASE_VARIABLE):
        quick_start()


def test_expiry_gives_a_token_that_ends_in_seven_days(
    lacre: Lacre, monkeypatch: pytest.MonkeyPatch
) -> None:
    _set_clock(monkeypatch, FIXED_NOW)
    opened = expiry(lacre)
    assert opened.value == {"invoice": 1042}
    assert opened.expires_at == datetime(2026, 12, 15, 12, tzinfo=UTC)


def test_purpose_gives_a_token_that_opens_only_with_its_purpose(lacre: Lacre) -> None:
    token, value = purpose(lacre)
    assert value == {"invoice": 1042}
    with pytest.raises(InvalidTokenError):
        lacre.open(token)


def test_errors_answers_200_410_or_404(
    lacre: Lacre, monkeypatch: pytest.MonkeyPatch
) -> None:
    _set_clock(monkeypatch, FIXED_NOW)
    token = lacre.seal({"page": 3}, expires_in=60)
    assert errors(lacre, token) == (200, {"page": 3})
    assert errors(lacre, token[1:]) == (404, "Not found")
    _set_clock(monkeypatch, FIXED_NOW + MINUTE + timedelta(seconds=1))
    assert errors(lacre, token) == (410, "This link has expired")
