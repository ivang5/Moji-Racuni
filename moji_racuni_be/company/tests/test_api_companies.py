"""
Testovi: preduzeća (/api/companies/...): lista, detalj sa prodajnim mestima, dodela tipa, logo.
Kreiranje preko linka računa je u receipt/tests/test_api_receipt_import.py, a lični tipovi u
test_api_company_types.py.

Prijavljen korisnik bez prava na akciju dobija 403, a 401 samo neprijavljen korisnik.
"""
import io
import os
import re

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from company.models import Company, CompanyUnit
from company.tests.factories import CompanyFactory, CompanyTypeFactory, CompanyUnitFactory
from receipt.tests.datasets import PERIOD, assert_json
from receipt.tests.factories import ReceiptFactory

pytestmark = pytest.mark.django_db

LIST_URL = "/api/companies/"


def _tins(rows):
    return [row["tin"] for row in rows]


def _type(company_type):
    return {"id": company_type.id, "name": company_type.name, "description": company_type.description}


def _unit(unit):
    return {
        "id": unit.id, "name": unit.name, "address": unit.address, "place": unit.place,
        "municipality": unit.municipality, "category": unit.category,
    }


@pytest.fixture
def alice_client(auth_client, stats_data):
    return auth_client(stats_data.alice)


# ----------------------------------------------------------
#  GET /api/companies/<tin>/
# ----------------------------------------------------------

def test_companies_require_authentication(api_client, stats_data):
    assert api_client.get(f"/api/companies/{stats_data.c1.tin}/").status_code == 401


def test_company_retrieve_has_units_type_and_visits(alice_client, stats_data):
    d = stats_data

    response = alice_client.get(f"/api/companies/{d.c1.tin}/")

    assert response.status_code == 200
    #* Jedan zahtev umesto četiri (preduzeće, prodajna mesta, tip, posete). Tip je samo korisnikov
    #* (bob "Prodavnica" se ne vidi); posete i potrošnja bez ograničenja perioda (uključuje A_OUT iz 2024)
    assert_json(response.json(), {
        "tin": 100000001,
        "name": "Alfa Market",
        "image": None,
        "type": _type(d.alice_market),
        "visits": 4,
        "spent": 5119.99,
        "units": [_unit(d.u1), _unit(d.u2)],
    })


def test_company_retrieve_admin_deduplicates_and_has_no_type(admin_api_client, stats_data):
    #* ADMIN: deduplikovani računi kao u ostaloj statistici (B1 je isti račun kao A1); tipovi su lični
    body = admin_api_client.get(f"/api/companies/{stats_data.c1.tin}/").json()

    assert_json({key: body[key] for key in ("type", "visits", "spent")}, {"type": None, "visits": 4, "spent": 5119.99})


def test_company_retrieve_without_visits(alice_client, stats_data):
    body = alice_client.get(f"/api/companies/{stats_data.c3.tin}/").json()

    assert_json({key: body[key] for key in ("type", "visits", "spent")}, {"type": None, "visits": 0, "spent": 0.0})


def test_company_retrieve_query_count(alice_client, stats_data, django_assert_num_queries):
    #* Prijava + preduzeće sa posetama i potrošnjom + prodajna mesta + tip korisnika
    with django_assert_num_queries(4):
        alice_client.get(f"/api/companies/{stats_data.c1.tin}/")


@pytest.mark.parametrize("tin", ["999999999", "abc"], ids=["nepostojeci", "neispravan"])
def test_company_retrieve_unknown_returns_404(regular_client, tin):
    response = regular_client.get(f"/api/companies/{tin}/")

    assert response.status_code == 404
    assert response.json()["code"] == "NOT_FOUND"


@pytest.mark.parametrize("path", ["/api/companies/{tin}/visits/", "/api/company/units/", "/api/company/units/{unit}/"])
def test_old_company_detail_endpoints_are_removed(alice_client, stats_data, path):
    #* Prodajna mesta i posete su deo detalja preduzeća
    url = path.format(tin=stats_data.c1.tin, unit=stats_data.u1.id)

    assert alice_client.get(url, {"tin": stats_data.c1.tin}).status_code == 404


# ----------------------------------------------------------
#  GET /api/companies/ (lista)
# ----------------------------------------------------------

def test_companies_list_regular_sees_only_visited_companies(alice_client, stats_data):
    d = stats_data

    response = alice_client.get(LIST_URL)

    assert response.status_code == 200
    body = response.json()
    assert (body["page"], body["pageCount"], body["count"]) == (1, 1, 2)
    #* Gama Pekara (samo bob) se ne vidi. Red ima sopstveni tip i broj poseta (kartica ne šalje
    #* dodatne zahteve); preduzeće bez slike ima image null (ranije ""). Podrazumevano po nazivu.
    assert_json(body["results"], [
        {"tin": 100000001, "name": "Alfa Market", "image": None, "type": _type(d.alice_market), "visits": 4},
        {"tin": 100000002, "name": "Beta Apoteka", "image": None, "type": _type(d.alice_apoteka), "visits": 1},
    ])


def test_companies_list_image_is_absolute_url(alice_client, stats_data):
    Company.objects.filter(tin=stats_data.c1.tin).update(image="images/logo.png")

    rows = alice_client.get(LIST_URL).json()["results"]

    assert rows[0]["image"] == "http://testserver/media/images/logo.png"


def test_companies_list_old_filter_path_is_removed(regular_client):
    assert regular_client.get("/api/companies/filter/").status_code == 404


def test_companies_list_admin_sees_all_companies(admin_api_client, stats_data):
    CompanyFactory(tin=100000009, name="Bez računa")

    rows = admin_api_client.get(LIST_URL, {"sort": "-name"}).json()["results"]

    #* Gama Pekara > Bez računa > Beta Apoteka > Alfa Market; ADMIN nema tipove, posete su svih korisnika
    assert _tins(rows) == [100000003, 100000009, 100000002, 100000001]
    assert [(row["type"], row["visits"]) for row in rows] == [(None, 1), (None, 0), (None, 1), (None, 4)]


@pytest.mark.parametrize(
    "params, expected",
    [
        pytest.param({"q": "BETA"}, [100000002], id="naziv-case-insensitive"),
        pytest.param({"q": "apoteka"}, [100000002], id="deo-naziva"),
        pytest.param({"q": "100000002"}, [100000002], id="pib"),
        pytest.param({"q": "10000000"}, [100000001, 100000002], id="pocetak-pib-a"),
        #* PIB se traži od početka (ranije bilo gde u PIB-u)
        pytest.param({"q": "0002"}, [], id="sredina-pib-a"),
        pytest.param({"type": "none"}, [], id="bez-tipa"),
        pytest.param({"sort": "-tin"}, [100000002, 100000001], id="sort-pib-opadajuce"),
        pytest.param({"sort": "-visits"}, [100000001, 100000002], id="sort-najvise-poseta"),
        pytest.param({"sort": "visits"}, [100000002, 100000001], id="sort-najmanje-poseta"),
    ],
)
def test_companies_list_params(alice_client, stats_data, params, expected):
    rows = alice_client.get(LIST_URL, params).json()["results"]

    assert _tins(rows) == expected


def test_companies_list_by_own_type(alice_client, stats_data):
    rows = alice_client.get(LIST_URL, {"type": stats_data.alice_market.id}).json()["results"]

    assert _tins(rows) == [100000001]


def test_companies_list_by_type_uses_only_own_types(alice_client, auth_client, stats_data):
    #* "Prodavnica" je bob-ov tip (Alfa Market, Gama Pekara); tuđi tip ne daje nijedno preduzeće
    prodavnica = stats_data.bob_prodavnica.id
    assert alice_client.get(LIST_URL, {"type": prodavnica}).json()["results"] == []

    bob_rows = auth_client(stats_data.bob).get(LIST_URL, {"type": prodavnica}).json()["results"]
    assert _tins(bob_rows) == [100000001, 100000003]
    assert {row["type"]["name"] for row in bob_rows} == {"Prodavnica"}


def test_companies_list_without_own_type(auth_client, stats_data):
    #* Beta Apoteka ima samo alice-in tip, pa je za boba bez tipa
    d = stats_data
    ReceiptFactory(user=d.bob, companyUnit=d.u3)

    rows = auth_client(d.bob).get(LIST_URL, {"type": "none"}).json()["results"]

    assert _tins(rows) == [100000002]
    assert rows[0]["type"] is None


@pytest.mark.parametrize(
    "sort, expected",
    [
        #* bob: Gama Pekara "Ananas", Alfa Market "Prodavnica"; Beta Apoteka bez svog tipa je na kraju u oba smera
        pytest.param("type", [100000003, 100000001, 100000002], id="rastuce"),
        pytest.param("-type", [100000001, 100000003, 100000002], id="opadajuce"),
    ],
)
def test_companies_list_sort_by_type_uses_own_types(auth_client, stats_data, sort, expected):
    d = stats_data
    client = auth_client(d.bob)
    d.c3.type.set([CompanyTypeFactory(user=d.bob, name="Ananas")])
    ReceiptFactory(user=d.bob, companyUnit=d.u3)

    rows = client.get(LIST_URL, {"sort": sort}).json()["results"]

    assert _tins(rows) == expected


def test_company_with_types_of_several_users_is_listed_once(admin_api_client, stats_data):
    #* ADMIN nema tipove: isti (prazan) tip, pa po nazivu
    rows = admin_api_client.get(LIST_URL, {"sort": "type"}).json()["results"]

    assert _tins(rows) == [100000001, 100000002, 100000003]


def test_companies_list_pagination(admin_api_client):
    for i in range(13):
        CompanyFactory(tin=100000100 + i, name=f"Preduzeće {i:02d}")

    page1 = admin_api_client.get(LIST_URL).json()
    page2 = admin_api_client.get(LIST_URL, {"page": 2}).json()

    assert (page1["pageCount"], page1["count"], len(page1["results"])) == (2, 13, 12)
    assert (page2["page"], _tins(page2["results"])) == (2, [100000112])


@pytest.mark.parametrize("companies_count", [1, 12])
def test_companies_list_query_count_does_not_depend_on_rows(auth_client, regular_user, django_assert_num_queries, companies_count):
    #* Prijava + COUNT + stranica (sa posetama) + tipovi korisnika za sva preduzeća sa stranice
    for i in range(companies_count):
        company = CompanyFactory(tin=100000100 + i, type=[CompanyTypeFactory(user=regular_user)])
        ReceiptFactory(user=regular_user, companyUnit__company=company)

    client = auth_client(regular_user)

    with django_assert_num_queries(4):
        rows = client.get(LIST_URL, {"q": "preduzeće", "sort": "type"}).json()["results"]

    assert len(rows) == companies_count
    assert all(row["type"] and row["visits"] == 1 for row in rows)


@pytest.mark.parametrize(
    "params, field",
    [
        pytest.param({"type": "market"}, "type", id="naziv-tipa-umesto-id-ja"),
        pytest.param({"type": "-1"}, "type", id="negativan-id-tipa"),
        pytest.param({"type": "1" * 19}, "type", id="predugacak-id-tipa"),
        pytest.param({"sort": "visit"}, "sort", id="nepoznat-sort"),
        pytest.param({"q": "x" * 101}, "q", id="predugacka-pretraga"),
    ],
)
def test_companies_list_with_invalid_params_returns_400(regular_client, params, field):
    response = regular_client.get(LIST_URL, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == [field]


def test_companies_list_type_error_is_in_serbian(regular_client):
    response = regular_client.get(LIST_URL, {"type": "market"})

    assert response.json()["fieldErrors"] == {"type": ['Očekivan je id tipa ili "none".']}


@pytest.mark.parametrize("type_id", ["999999999999999999", "0"])
def test_companies_list_by_unknown_type_finds_nothing(alice_client, stats_data, type_id):
    assert alice_client.get(LIST_URL, {"type": type_id}).json()["results"] == []


# ----------------------------------------------------------
#  Statistika preduzeća: GET /api/stats/companies/ (golden, skup iz receipt/tests/datasets.py)
# ----------------------------------------------------------

STATS_URL = "/api/stats/companies/"


def _company_row(receipt_count, price_sum, unit_count, tin, name):
    return {"companyTin": tin, "companyName": name, "receiptCount": receipt_count, "priceSum": price_sum, "unitCount": unit_count}


ALFA_ALICE = _company_row(3, 4120.0, 2, 100000001, "Alfa Market")
BETA_ALICE = _company_row(1, 250.5, 1, 100000002, "Beta Apoteka")


def _top(client, order, limit=5):
    return client.get(STATS_URL, {**PERIOD, "order": order, "limit": limit}).json()


def test_top_companies_regular(alice_client):
    assert_json(_top(alice_client, "spent"), [ALFA_ALICE, BETA_ALICE])
    assert_json(_top(alice_client, "spent", limit=1), [ALFA_ALICE])
    assert_json(_top(alice_client, "visits"), [ALFA_ALICE, BETA_ALICE])


def test_top_companies_other_regular(auth_client, stats_data):
    client = auth_client(stats_data.bob)
    alfa = _company_row(1, 1000.0, 1, 100000001, "Alfa Market")
    gama = _company_row(1, 500.0, 1, 100000003, "Gama Pekara")

    assert_json(_top(client, "spent"), [alfa, gama])
    #* Isti broj poseta -> sekundarno po iznosu
    assert_json(_top(client, "visits"), [alfa, gama])


def test_top_companies_admin(admin_api_client, stats_data):
    gama = _company_row(1, 500.0, 1, 100000003, "Gama Pekara")
    expected = [ALFA_ALICE, gama, BETA_ALICE]

    assert_json(_top(admin_api_client, "spent"), expected)
    assert_json(_top(admin_api_client, "visits"), expected)


@pytest.mark.parametrize(
    "params, field",
    [
        pytest.param({"dateFrom": "2025-01-01", "order": "spent", "limit": 5}, "dateTo", id="bez-datuma-do"),
        pytest.param({**PERIOD, "order": "spent", "limit": "x"}, "limit", id="limit-nije-broj"),
        pytest.param({**PERIOD, "order": "most-spent", "limit": 5}, "order", id="nepoznat-order"),
        pytest.param({**PERIOD, "limit": 5}, "order", id="bez-order"),
    ],
)
def test_top_companies_bad_params_return_400(regular_client, params, field):
    response = regular_client.get(STATS_URL, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == [field]


@pytest.mark.parametrize("path", ["/api/companies/visited/", "/api/companies/most-spent/", "/api/companies/most-visited/"])
def test_old_company_statistics_endpoints_are_removed(regular_client, path):
    assert regular_client.get(path, {**PERIOD, "limit": 5}).status_code == 404


# ----------------------------------------------------------
#  PUT /api/companies/<tin>/type/
# ----------------------------------------------------------

def _set_type(client, company, type_id):
    return client.put(f"/api/companies/{company.tin}/type/", {"type": type_id}, format="json")


def test_set_type_replaces_only_own_type(alice_client, stats_data):
    d = stats_data

    response = _set_type(alice_client, d.c1, d.alice_apoteka.id)

    assert response.status_code == 200
    #* Odgovor je detalj preduzeća sa novim tipom
    assert response.json()["type"] == _type(d.alice_apoteka)
    #* alice "Market" zamenjen sa "Apoteka", bob "Prodavnica" ostaje
    assert sorted(t.id for t in d.c1.type.all()) == sorted([d.alice_apoteka.id, d.bob_prodavnica.id])


def test_set_type_null_removes_own_type(alice_client, stats_data):
    d = stats_data

    response = _set_type(alice_client, d.c1, None)

    assert response.status_code == 200
    assert response.json()["type"] is None
    assert list(d.c1.type.all()) == [d.bob_prodavnica]


@pytest.mark.parametrize("value", ["foreign", "abc", 999999], ids=["tip-drugog-korisnika", "tekst", "nepostojeci"])
def test_set_type_to_invalid_type_returns_400(alice_client, stats_data, value):
    #* Ranije: tuđi ili nepostojeći tip -> 404, tekst -> 500
    d = stats_data
    type_id = d.bob_prodavnica.id if value == "foreign" else value

    response = _set_type(alice_client, d.c2, type_id)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["type"]
    assert list(d.c2.type.all()) == [d.alice_apoteka]


def test_set_type_without_type_returns_400(alice_client, stats_data):
    response = alice_client.put(f"/api/companies/{stats_data.c1.tin}/type/", {}, format="json")

    assert response.json()["fieldErrors"] == {"type": ["Polje je obavezno."]}


def test_set_type_of_unknown_company_returns_404(alice_client, stats_data):
    response = alice_client.put("/api/companies/999999999/type/", {"type": None}, format="json")

    assert response.status_code == 404


def test_old_change_type_path_is_removed(alice_client, stats_data):
    response = alice_client.put(f"/api/companies/{stats_data.c1.tin}/change-type/", {"type": "none"}, format="json")

    assert response.status_code == 404


# ----------------------------------------------------------
#  PUT /api/companies/<tin>/image/ (ADMIN)
# ----------------------------------------------------------

def _image_upload(name="logo.png", fmt="PNG", size=(4, 4), content_type="image/png"):
    buffer = io.BytesIO()
    Image.new("RGB", size, "green").save(buffer, format=fmt)
    return SimpleUploadedFile(name, buffer.getvalue(), content_type=content_type)


@pytest.fixture
def media_root(settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    return tmp_path


def _change_img(client, company, upload):
    return client.put(f"/api/companies/{company.tin}/image/", {"img": upload}, format="multipart")


@pytest.mark.parametrize(
    "fmt, content_type, extension",
    [("PNG", "image/png", "png"), ("JPEG", "image/jpeg", "jpg"), ("WEBP", "image/webp", "webp")],
)
def test_admin_changes_company_image(admin_api_client, media_root, fmt, content_type, extension):
    company = CompanyFactory(tin=100000001)

    response = _change_img(admin_api_client, company, _image_upload("../../logo firme.png", fmt, content_type=content_type))

    assert response.status_code == 200
    company.refresh_from_db()
    #* Ime fajla je nasumično (uuid), ekstenzija prema stvarnom formatu slike
    assert re.fullmatch(rf"images/[0-9a-f]{{32}}\.{extension}", company.image.name)
    #* Apsolutni URL slike (ranije detalj "/media/...", a lista "images/...")
    assert response.json()["image"] == f"http://testserver/media/{company.image.name}"
    assert (media_root / company.image.name).exists()


def test_changing_company_image_deletes_old_file(admin_api_client, media_root):
    company = CompanyFactory(tin=100000001)
    _change_img(admin_api_client, company, _image_upload())
    company.refresh_from_db()
    old_name = company.image.name

    response = _change_img(admin_api_client, company, _image_upload())

    assert response.status_code == 200
    company.refresh_from_db()
    assert company.image.name != old_name
    assert not (media_root / old_name).exists()
    assert sorted(p.name for p in (media_root / "images").iterdir()) == [company.image.name.split("/")[1]]


@pytest.mark.parametrize(
    "upload",
    [
        pytest.param(SimpleUploadedFile("logo.png", b"nije slika", content_type="image/png"), id="nije-slika"),
        pytest.param(
            SimpleUploadedFile("logo.svg", b'<svg xmlns="http://www.w3.org/2000/svg"></svg>', content_type="image/svg+xml"),
            id="svg",
        ),
        pytest.param(_image_upload("logo.gif", "GIF", content_type="image/gif"), id="gif"),
        pytest.param(_image_upload("logo.png", size=(4097, 1)), id="prevelike-dimenzije"),
        pytest.param(None, id="bez-fajla"),
    ],
)
def test_change_company_image_rejects_invalid_upload(admin_api_client, media_root, upload):
    company = CompanyFactory(tin=100000001)
    data = {"img": upload} if upload is not None else {}

    response = admin_api_client.put(f"/api/companies/{company.tin}/image/", data, format="multipart")

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["img"]
    company.refresh_from_db()
    assert not company.image
    assert not (media_root / "images").exists()


def test_change_company_image_rejects_too_large_file(admin_api_client, media_root):
    company = CompanyFactory(tin=100000001)
    #* Šum se ne kompresuje: PNG 1000x1000 RGB je ~3 MB (granica je 2 MB)
    buffer = io.BytesIO()
    Image.frombytes("RGB", (1000, 1000), os.urandom(3 * 1000 * 1000)).save(buffer, format="PNG")
    upload = SimpleUploadedFile("logo.png", buffer.getvalue(), content_type="image/png")

    response = _change_img(admin_api_client, company, upload)

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"img": ["Slika može imati najviše 2 MB."]}
    company.refresh_from_db()
    assert not company.image


@pytest.mark.parametrize(
    "upload, message",
    [
        pytest.param(SimpleUploadedFile("logo.png", b"nije slika", content_type="image/png"), "Fajl nije ispravna slika.", id="nije-slika"),
        pytest.param(None, "Polje je obavezno.", id="bez-fajla"),
    ],
)
def test_change_company_image_errors_are_in_serbian(admin_api_client, media_root, upload, message):
    company = CompanyFactory(tin=100000001)
    data = {"img": upload} if upload is not None else {}

    response = admin_api_client.put(f"/api/companies/{company.tin}/image/", data, format="multipart")

    assert response.json()["fieldErrors"] == {"img": [message]}


def test_regular_cannot_change_company_image(regular_client, media_root):
    company = CompanyFactory(tin=100000001)

    response = _change_img(regular_client, company, _image_upload())

    assert response.status_code == 403
    company.refresh_from_db()
    assert not company.image


# ----------------------------------------------------------
#  Izmena i brisanje preduzeća i prodajnih mesta ne postoje
# ----------------------------------------------------------

@pytest.mark.parametrize("client_fixture", ["admin_api_client", "regular_client"])
def test_company_delete_and_update_are_not_allowed(request, client_fixture):
    client = request.getfixturevalue(client_fixture)
    company = CompanyFactory()

    assert client.delete(f"/api/companies/{company.tin}/").status_code == 405
    assert client.put(f"/api/companies/{company.tin}/", {"name": "x"}, format="json").status_code == 405
    assert Company.objects.filter(tin=company.tin).exists()


@pytest.mark.parametrize("client_fixture", ["admin_api_client", "regular_client"])
def test_company_unit_endpoints_are_removed(request, client_fixture):
    client = request.getfixturevalue(client_fixture)
    unit = CompanyUnitFactory()

    assert client.delete(f"/api/company/units/{unit.id}/").status_code == 404
    assert CompanyUnit.objects.filter(id=unit.id).exists()
