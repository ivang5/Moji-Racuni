"""
Testovi HTTP klijenta za PURS (receipt/services/purs/client.py): provera i normalizacija linka,
mapiranje odgovora PURS-a na greške, redirect-i, ponovni pokušaj, limit veličine. Mreža se mock-uje.
"""
import logging
from decimal import Decimal

import pytest
import requests
from urllib3.exceptions import MaxRetryError, NewConnectionError

from receipt.services.purs import client
from receipt.services.purs.client import fetch_receipt, normalize_receipt_url
from receipt.services.purs.exceptions import (
    InvalidReceiptUrl,
    PursUnavailable,
    ReceiptNotAvailable,
    ReceiptParseError,
)
from receipt.tests.purs_samples import RECEIPT_URL, FakeResponse, install_fake_purs, purs_receipt

VL = "QUJDREVGR0g+aWprbA/1234=="


@pytest.fixture
def purs(monkeypatch):
    return install_fake_purs(monkeypatch)


# ----------------------------------------------------------
#  normalize_receipt_url
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "url",
    [
        f"https://suf.purs.gov.rs/v/?vl={VL}",
        f"  https://suf.purs.gov.rs/v/?vl={VL}\n",
        "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g%2BaWprbA%2F1234%3D%3D",
        "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g%2baWprbA%2f1234%3d%3d",
        #* Neka aplikacija je '+' pretvorila u razmak
        "https://suf.purs.gov.rs/v/?vl=QUJDREVGR0g aWprbA/1234==",
        f"HTTPS://SUF.PURS.GOV.RS/v/?vl={VL}",
        f"https://suf.purs.gov.rs:443/v/?vl={VL}",
        f"https://suf.purs.gov.rs/v?vl={VL}",
        f"https://suf.purs.gov.rs/v/?utm=x&vl={VL}&lang=sr",
        f"https://suf.purs.gov.rs/v/?vl={VL}#detalji",
    ],
)
def test_normalize_gives_canonical_link_for_variants_of_same_link(url):
    assert normalize_receipt_url(url) == f"https://suf.purs.gov.rs/v/?vl={VL}"


@pytest.mark.parametrize(
    "url",
    [
        None,
        123,
        "",
        "   ",
        "nije-link",
        f"https://suf.purs.gov.rs/v/?vl={'A' * client.MAX_URL_LENGTH}",
        f"http://suf.purs.gov.rs/v/?vl={VL}",
        f"ftp://suf.purs.gov.rs/v/?vl={VL}",
        f"https://example.com/v/?vl={VL}",
        f"https://suf.purs.gov.rs.example.com/v/?vl={VL}",
        f"https://example.com/suf.purs.gov.rs/v/?vl={VL}",
        f"https://suf.purs.gov.rs@example.com/v/?vl={VL}",
        f"https://user:pass@suf.purs.gov.rs/v/?vl={VL}",
        f"https://192.168.1.1/v/?vl={VL}",
        f"https://127.0.0.1/v/?vl={VL}",
        f"https://suf.purs.gov.rs:8443/v/?vl={VL}",
        f"https://suf.purs.gov.rs:abc/v/?vl={VL}",
        f"https://suf.purs.gov.rs/x/?vl={VL}",
        f"https://suf.purs.gov.rs/v/x?vl={VL}",
        f"https://suf.purs.gov.rs/Error/Forbidden?vl={VL}",
        "https://suf.purs.gov.rs/v/",
        "https://suf.purs.gov.rs/v/?vl=",
        f"https://suf.purs.gov.rs/v/?vl={VL}&vl={VL}",
        "https://suf.purs.gov.rs/v/?vl=SEED-qa_regular-001",
        "https://suf.purs.gov.rs/v/?vl=%3Cscript%3E",
        "https://suf.purs.gov.rs/v/?vl=ABC%26x=1",
        "https://suf.purs.gov.rs/v/?vl=AB==C",
    ],
)
def test_normalize_rejects_everything_else(url):
    with pytest.raises(InvalidReceiptUrl):
        normalize_receipt_url(url)


def test_normalize_uses_allowed_hosts_from_settings(settings):
    settings.PURS_ALLOWED_HOSTS = ["suf.purs.gov.rs", "Test.Example.com"]

    assert normalize_receipt_url(f"https://TEST.example.com/v/?vl={VL}") == f"https://test.example.com/v/?vl={VL}"
    with pytest.raises(InvalidReceiptUrl):
        normalize_receipt_url(f"https://other.example.com/v/?vl={VL}")


# ----------------------------------------------------------
#  fetch_receipt: uspešan zahtev
# ----------------------------------------------------------

def test_fetch_requests_json_once_with_safe_options(purs):
    data = fetch_receipt("https://suf.purs.gov.rs/v?vl=QUJDREVGR0g%2BaWprbA%2F1234%3D%3D")

    assert data["invoiceResult"]["totalAmount"] == Decimal("1660.0")
    assert isinstance(data["invoiceRequest"]["items"][0]["quantity"], Decimal)
    [(url, kwargs)] = purs.calls
    assert url == RECEIPT_URL
    assert kwargs["headers"] == {"Accept": "application/json", "User-Agent": client.USER_AGENT}
    assert kwargs["timeout"] == (client.CONNECT_TIMEOUT_SECONDS, client.READ_TIMEOUT_SECONDS)
    assert kwargs["allow_redirects"] is False
    assert kwargs["stream"] is True
    assert all(response.closed for response in purs.responses)


def test_fetch_accepts_json_with_bom(purs):
    purs.set(FakeResponse(200, b"\xef\xbb\xbf" + FakeResponse.json_body(purs_receipt())._body))

    assert fetch_receipt(RECEIPT_URL)["invoiceResult"]["invoiceNumber"] == "TESTTEST-TESTTEST-1"


def test_invalid_link_is_rejected_without_request(purs):
    with pytest.raises(InvalidReceiptUrl):
        fetch_receipt("https://example.com/v/?vl=X")
    assert purs.calls == []


# ----------------------------------------------------------
#  fetch_receipt: redirect-i
# ----------------------------------------------------------

def test_redirect_to_receipt_page_on_allowed_host_is_followed(purs):
    purs.set(
        FakeResponse(302, headers={"Location": "/v/?vl=REVG%2B"}),
        FakeResponse.json_body(purs_receipt()),
    )

    fetch_receipt(RECEIPT_URL)

    assert purs.urls == [RECEIPT_URL, "https://suf.purs.gov.rs/v/?vl=REVG+"]
    assert all(response.closed for response in purs.responses)


@pytest.mark.parametrize(
    "location",
    [
        "http://suf.purs.gov.rs/Error/Forbidden",
        "/Error/Forbidden",
        "https://example.com/v/?vl=QUJD",
        "https://127.0.0.1/v/?vl=QUJD",
        "",
    ],
)
def test_redirect_outside_receipt_page_is_not_followed(purs, location):
    purs.set(FakeResponse(302, headers={"Location": location}))

    with pytest.raises(InvalidReceiptUrl):
        fetch_receipt(RECEIPT_URL)
    assert len(purs.calls) == 1


@pytest.mark.parametrize(
    "location",
    [
        "https://suf.purs.gov.rs/Error/ServiceUnavailable",
        "/Error/ServiceUnavailable",
        "/error/serviceunavailable/",
        "http://suf.purs.gov.rs/Error/ServiceUnavailable?aspxerrorpath=/v/",
        "/Error/InternalServerError",
        "/Error/BadGateway",
        "/Error/GatewayTimeout",
        "/Error/TooManyRequests",
    ],
)
def test_redirect_to_unavailable_error_page_means_purs_is_unavailable(purs, location):
    purs.set(FakeResponse(302, headers={"Location": location}))

    with pytest.raises(PursUnavailable):
        fetch_receipt(RECEIPT_URL)
    assert len(purs.calls) == 1
    assert all(response.closed for response in purs.responses)


@pytest.mark.parametrize(
    "location",
    [
        "/Error/NotFound",
        "/Error/ServiceUnavailableX",
        "/v/Error/ServiceUnavailable",
        "https://example.com/Error/ServiceUnavailable",
    ],
)
def test_redirect_to_other_error_page_is_invalid_url(purs, location):
    purs.set(FakeResponse(302, headers={"Location": location}))

    with pytest.raises(InvalidReceiptUrl):
        fetch_receipt(RECEIPT_URL)


def test_too_many_redirects(purs):
    purs.set(FakeResponse(301, headers={"Location": "/v/?vl=QUJD"}))

    with pytest.raises(PursUnavailable):
        fetch_receipt(RECEIPT_URL)
    assert len(purs.calls) == client.MAX_REDIRECTS + 1


# ----------------------------------------------------------
#  fetch_receipt: statusi i mrežne greške
# ----------------------------------------------------------

@pytest.mark.parametrize(
    "status_code, error",
    [
        (400, InvalidReceiptUrl),
        (403, InvalidReceiptUrl),
        (404, ReceiptNotAvailable),
        (429, PursUnavailable),
        (500, PursUnavailable),
        (502, PursUnavailable),
        (503, PursUnavailable),
        (204, ReceiptParseError),
    ],
)
def test_status_codes_are_mapped_to_errors(purs, status_code, error):
    purs.set(FakeResponse(status_code))

    with pytest.raises(error):
        fetch_receipt(RECEIPT_URL)
    assert len(purs.calls) == 1


@pytest.mark.parametrize(
    "error",
    [requests.exceptions.ConnectionError(), requests.exceptions.ConnectTimeout(), requests.exceptions.ReadTimeout(), requests.exceptions.SSLError()],
    ids=["connection-error", "connect-timeout", "read-timeout", "ssl-error"],
)
def test_network_error_is_retried_once(purs, error):
    purs.set(error, FakeResponse.json_body(purs_receipt()))

    assert fetch_receipt(RECEIPT_URL)["isValid"] is True
    assert len(purs.calls) == 2


def test_network_error_after_retry_means_purs_unavailable(purs):
    purs.set(requests.exceptions.ReadTimeout())

    with pytest.raises(PursUnavailable):
        fetch_receipt(RECEIPT_URL)
    assert len(purs.calls) == 2


def test_network_error_is_logged_without_receipt_link(purs, caplog):
    #* urllib3 u poruku greške konekcije upisuje putanju zahteva, sa parametrom vl
    reason = NewConnectionError(None, "Failed to establish a new connection: [Errno 111] Connection refused")
    purs.set(requests.exceptions.ConnectionError(MaxRetryError(None, f"/v/?vl={VL}", reason)))

    with caplog.at_level(logging.INFO, logger=client.__name__), pytest.raises(PursUnavailable):
        fetch_receipt(RECEIPT_URL)

    assert "Connection refused" in caplog.text
    assert "/v/?[...]" in caplog.text
    assert VL not in caplog.text
    assert "vl=" not in caplog.text


def test_other_request_errors_are_not_retried(purs):
    purs.set(requests.exceptions.TooManyRedirects())

    with pytest.raises(PursUnavailable):
        fetch_receipt(RECEIPT_URL)
    assert len(purs.calls) == 1


def test_error_while_reading_body_means_purs_unavailable(purs):
    purs.set(FakeResponse(200, chunks=[b'{"a":', requests.exceptions.ConnectionError()]))

    with pytest.raises(PursUnavailable):
        fetch_receipt(RECEIPT_URL)


# ----------------------------------------------------------
#  fetch_receipt: telo odgovora
# ----------------------------------------------------------

def test_response_declared_too_large_is_not_read(purs):
    purs.set(FakeResponse(200, chunks=[], headers={"Content-Length": str(client.MAX_RESPONSE_BYTES + 1)}))

    with pytest.raises(ReceiptParseError):
        fetch_receipt(RECEIPT_URL)


def test_response_body_over_limit_is_rejected(purs, monkeypatch):
    monkeypatch.setattr(client, "MAX_RESPONSE_BYTES", 10)
    purs.set(FakeResponse(200, chunks=[b'{"a": "', b"0123456789", b'"}']))

    with pytest.raises(ReceiptParseError):
        fetch_receipt(RECEIPT_URL)
    assert purs.responses[0].closed


@pytest.mark.parametrize(
    "response",
    [
        pytest.param(FakeResponse(200, "<html>račun</html>", headers={"Content-Type": "text/html; charset=utf-8"}), id="html"),
        pytest.param(FakeResponse(200, "{nije json"), id="neispravan-json"),
        pytest.param(FakeResponse(200, b"\xff\xfe"), id="nije-utf8"),
        pytest.param(FakeResponse(200, "[1, 2]"), id="lista"),
    ],
)
def test_unexpected_body_raises_parse_error(purs, response):
    purs.set(response)

    with pytest.raises(ReceiptParseError):
        fetch_receipt(RECEIPT_URL)
