"""
HTTP klijent za stranicu računa na PURS-u (https://suf.purs.gov.rs/v/?vl=...).

Ista adresa koju browser otvara kao HTML vraća račun kao JSON kada zahtev nosi
`Accept: application/json`, pa je za uvoz računa dovoljan jedan zahtev.

Server šalje zahteve samo na `https://<host iz PURS_ALLOWED_HOSTS>/v/?vl=<base64>`: adresa se
uvek sastavlja iz proverenih delova (host iz liste, vl samo iz base64 azbuke), pa link iz zahteva
ne može da usmeri server na drugu adresu (ni preko redirect-a).
"""
import json
import logging
import re
import time
from decimal import Decimal
from urllib.parse import unquote, urljoin, urlsplit

import requests
from django.conf import settings

from .exceptions import InvalidReceiptUrl, PursUnavailable, ReceiptNotAvailable, ReceiptParseError

logger = logging.getLogger(__name__)

RECEIPT_PATHS = ("/v/", "/v")
CANONICAL_RECEIPT_PATH = "/v/"
MAX_URL_LENGTH = 4096
CONNECT_TIMEOUT_SECONDS = 5
READ_TIMEOUT_SECONDS = 10
MAX_RESPONSE_BYTES = 1024 * 1024
MAX_REDIRECTS = 3
RETRY_DELAY_SECONDS = 0.5
USER_AGENT = "MojiRacuni/1.0"
_CHUNK_SIZE = 64 * 1024

#* vl je base64 (standardna azbuka: slova, cifre, '+', '/', '=' na kraju)
_VL_PATTERN = re.compile(r"[A-Za-z0-9+/]+={0,2}")

#* Upitni deo adrese u tekstu greške (do razmaka, navodnika ili zagrade)
_QUERY_IN_TEXT = re.compile(r"\?[^\s'\"()]*")

#* Stranice greške na koje PURS preusmerava svaki zahtev kada ne radi (npr. /Error/ServiceUnavailable);
#* ostale (npr. /Error/Forbidden za http:// link) znače da link nije ispravan
_UNAVAILABLE_ERROR_PAGE = re.compile(
    r"/Error/(ServiceUnavailable|InternalServerError|BadGateway|GatewayTimeout|TooManyRequests)/?",
    re.IGNORECASE,
)


def normalize_receipt_url(url):
    """
    Proverava link računa i vraća ga u jedinstvenom obliku `https://<host>/v/?vl=<vl>`.

    Varijante istog linka (http/https u velikim slovima, `/v` ili `/v/`, `%2B` umesto `+`,
    dodatni parametri) daju isti rezultat, pa se i duplikati prepoznaju po njemu.
    Baca InvalidReceiptUrl za sve što nije link računa sa dozvoljenog PURS hosta.
    """
    if not isinstance(url, str):
        raise InvalidReceiptUrl()
    url = url.strip()
    if not url or len(url) > MAX_URL_LENGTH:
        raise InvalidReceiptUrl()

    parts = urlsplit(url)
    try:
        port = parts.port
    except ValueError:
        raise InvalidReceiptUrl() from None
    host = (parts.hostname or "").lower()
    allowed_hosts = {allowed.lower() for allowed in settings.PURS_ALLOWED_HOSTS}
    if (
        parts.scheme != "https"
        or parts.username is not None
        or parts.password is not None
        or port not in (None, 443)
        or host not in allowed_hosts
        or parts.path not in RECEIPT_PATHS
    ):
        raise InvalidReceiptUrl()

    vl = _get_vl(parts.query)
    return f"https://{host}{CANONICAL_RECEIPT_PATH}?vl={vl}"


def _get_vl(query):
    #* Parametar se čita ručno: parse_qs bi '+' (deo base64 azbuke) pretvorio u razmak
    values = [value for name, _, value in (pair.partition("=") for pair in query.split("&")) if name == "vl"]
    if len(values) != 1:
        raise InvalidReceiptUrl()
    #* Razmak nije deo base64 azbuke: nastaje kada neka aplikacija '+' u linku pretvori u razmak
    vl = unquote(values[0]).replace(" ", "+")
    if not _VL_PATTERN.fullmatch(vl):
        raise InvalidReceiptUrl()
    return vl


def fetch_receipt(url):
    """
    Preuzima račun kao JSON (dict; decimalni brojevi su Decimal).

    Greške: InvalidReceiptUrl (link nije PURS link ili ga PURS odbija), ReceiptNotAvailable (404),
    PursUnavailable (mreža, timeout, 5xx, 429, preusmerenje na stranicu greške o nedostupnosti) i
    ReceiptParseError (odgovor nije JSON ili je prevelik).
    """
    current_url = normalize_receipt_url(url)
    for _ in range(MAX_REDIRECTS + 1):
        response = _get(current_url)
        try:
            if 300 <= response.status_code < 400:
                current_url = _redirect_target(current_url, response)
                continue
            _raise_for_status(response.status_code)
            return _parse_json(response, _read_body(response))
        finally:
            response.close()
    logger.warning("PURS je vratio previše redirect-a")
    raise PursUnavailable()


def _get(url):
    """GET sa jednim ponovnim pokušajem kada zahtev ne stigne do PURS-a ili odgovor ne stigne na vreme."""
    for attempt in (1, 2):
        try:
            return requests.get(
                url,
                headers={"Accept": "application/json", "User-Agent": USER_AGENT},
                timeout=(CONNECT_TIMEOUT_SECONDS, READ_TIMEOUT_SECONDS),
                allow_redirects=False,
                stream=True,
            )
        except (requests.ConnectionError, requests.Timeout) as e:
            if attempt == 1:
                logger.info("Zahtev ka PURS-u nije uspeo, ponovni pokušaj: %s", _log_safe(e))
                time.sleep(RETRY_DELAY_SECONDS)
                continue
            logger.warning("Zahtev ka PURS-u nije uspeo ni posle ponovnog pokušaja: %s", _log_safe(e))
            raise PursUnavailable() from e
        except requests.RequestException as e:
            logger.warning("Zahtev ka PURS-u nije uspeo: %s", _log_safe(e))
            raise PursUnavailable() from e


def _log_safe(error):
    """
    repr greške za log, bez upitnog dela adrese: poruke urllib3 (npr. "Max retries exceeded with url:
    /v/?vl=...") sadrže link računa, a on se ne upisuje u log.
    """
    return _QUERY_IN_TEXT.sub("?[...]", repr(error))


def _redirect_target(current_url, response):
    location = response.headers.get("Location") or ""
    if not location.strip():
        logger.warning("PURS je vratio HTTP %s bez Location zaglavlja", response.status_code)
        raise InvalidReceiptUrl()
    try:
        return normalize_receipt_url(urljoin(current_url, location))
    except InvalidReceiptUrl:
        #* Ceo link se ne loguje (sadrži podatke računa)
        target = urlsplit(urljoin(current_url, location))
        if _is_unavailable_error_page(target):
            logger.warning("PURS ne radi, preusmerava na %s", target.path)
            raise PursUnavailable() from None
        logger.warning("PURS preusmerava van stranice računa: %s://%s%s", target.scheme, target.netloc, target.path)
        raise


def _is_unavailable_error_page(target):
    allowed_hosts = {allowed.lower() for allowed in settings.PURS_ALLOWED_HOSTS}
    on_purs = (target.hostname or "").lower() in allowed_hosts
    return on_purs and bool(_UNAVAILABLE_ERROR_PAGE.fullmatch(target.path))


def _raise_for_status(status_code):
    if status_code == 200:
        return
    if status_code == 404:
        raise ReceiptNotAvailable()
    if status_code == 429 or status_code >= 500:
        logger.warning("PURS je vratio HTTP %s", status_code)
        raise PursUnavailable()
    if 400 <= status_code < 500:
        #* PURS za link koji ne može da pročita (izmenjen, skraćen, izmišljen) vraća 400 bez tela
        raise InvalidReceiptUrl()
    logger.warning("Neočekivan odgovor PURS-a: HTTP %s", status_code)
    raise ReceiptParseError()


def _read_body(response):
    declared_length = response.headers.get("Content-Length", "")
    if declared_length.isdigit() and int(declared_length) > MAX_RESPONSE_BYTES:
        logger.warning("Odgovor PURS-a je prevelik (%s B)", declared_length)
        raise ReceiptParseError()
    chunks = []
    size = 0
    try:
        for chunk in response.iter_content(chunk_size=_CHUNK_SIZE):
            size += len(chunk)
            if size > MAX_RESPONSE_BYTES:
                logger.warning("Odgovor PURS-a je prevelik (više od %s B)", MAX_RESPONSE_BYTES)
                raise ReceiptParseError()
            chunks.append(chunk)
    except requests.RequestException as e:
        logger.warning("Čitanje odgovora PURS-a nije uspelo: %s", _log_safe(e))
        raise PursUnavailable() from e
    return b"".join(chunks)


def _parse_json(response, body):
    content_type = response.headers.get("Content-Type", "")
    if "json" not in content_type.lower():
        logger.warning("PURS nije vratio JSON (Content-Type: %s)", content_type)
        raise ReceiptParseError()
    try:
        data = json.loads(body.decode("utf-8-sig"), parse_float=Decimal)
    except ValueError as e:
        logger.warning("Odgovor PURS-a nije ispravan JSON: %r", e)
        raise ReceiptParseError() from e
    if not isinstance(data, dict):
        raise ReceiptParseError()
    return data
