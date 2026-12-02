"""
Testovi: prijave nepravilnosti na računu (/api/reports/...).

Prijavljen korisnik bez prava na akciju dobija 403; tuđa prijava se REGULAR korisniku ponaša kao
nepostojeća (404).
"""
import datetime as dt

import pytest
from django.utils import timezone

from receipt.models import Report
from receipt.tests.datasets import assert_json
from receipt.tests.factories import ReceiptFactory, ReportFactory, local

pytestmark = pytest.mark.django_db

REPORT_FIELDS = {"id", "date", "request", "response", "closed", "seen", "receipt", "user", "username"}

LIST_URL = "/api/reports/"

@pytest.fixture
def reports(regular_user, other_regular_user):
    """r1, r2 = prijave korisnika `regular` (otvorena; zatvorena sa odgovorom), r3 = prijava `other_regular`."""
    r1 = ReportFactory(receipt__user=regular_user, date=local(2025, 4, 1, 10, 0), request="Pogrešan iznos")
    r2 = ReportFactory(
        receipt__user=regular_user, date=local(2025, 4, 2, 11, 0), request="Nedostaje stavka",
        response="Ispravljeno", closed=True, seen=False,
    )
    r3 = ReportFactory(receipt__user=other_regular_user, date=local(2025, 4, 3, 12, 0), request="Pogrešan datum")
    return r1, r2, r3


def _ids(rows):
    return [row["id"] for row in rows]


# ----------------------------------------------------------
#  GET /api/reports/ (lista)
# ----------------------------------------------------------

def test_reports_list_old_filter_path_is_removed(regular_client, reports):
    #* Lista je na korenu resursa; ranije /api/reports/filter/
    assert regular_client.get("/api/reports/filter/").status_code == 404


def test_reports_list_regular(regular_client, reports):
    r1, r2, _ = reports

    response = regular_client.get(LIST_URL)

    assert response.status_code == 200
    body = response.json()
    assert (body["page"], body["pageCount"], body["count"]) == (1, 1, 2)
    #* Svi parametri su opcioni; podrazumevano od najnovije prijave
    assert _ids(body["results"]) == [r2.id, r1.id]
    #* Isti oblik kao detalj: bool true/false, datum sa pomakom lokalne zone; username podnosioca
    assert_json(body["results"][0], {
        "id": r2.id,
        "date": "2025-04-02T11:00:00+02:00",
        "request": "Nedostaje stavka",
        "response": "Ispravljeno",
        "closed": True,
        "seen": False,
        "receipt": r2.receipt_id,
        "user": r2.user_id,
        "username": "regular",
    })


@pytest.mark.parametrize(
    "params, expected",
    [
        pytest.param({}, ["r3", "r2", "r1"], id="sve"),
        pytest.param({"q": "other"}, ["r3"], id="korisnik"),
        pytest.param({"q": "OTHER"}, ["r3"], id="korisnik-velika-slova"),
        pytest.param({"q": "Pogrešan"}, ["r3", "r1"], id="tekst-prijave"),
        pytest.param({"q": "POGREŠAN"}, ["r3", "r1"], id="prijava-velika-slova"),
        pytest.param({"q": "pogresan"}, ["r3", "r1"], id="prijava-bez-dijakritika"),
        pytest.param({"q": "ПОГРЕШАН"}, ["r3", "r1"], id="prijava-cirilicom"),
        #* "_" nije džoker: nalazi samo korisničko ime "other_regular"
        pytest.param({"q": "_"}, ["r3"], id="donja-crta-doslovno"),
        pytest.param({"status": "open"}, ["r3", "r1"], id="otvorene"),
        pytest.param({"status": "closed"}, ["r2"], id="zatvorene"),
        pytest.param({"status": "unseen"}, ["r2"], id="nevidjen-odgovor"),
        pytest.param({"dateFrom": "2025-04-02"}, ["r3", "r2"], id="samo-datum-od"),
        pytest.param({"dateTo": "2025-04-02"}, ["r1"], id="samo-datum-do"),
        pytest.param({"dateFrom": "2025-04-02", "dateTo": "2025-04-03"}, ["r2"], id="period"),
        pytest.param({"q": "pogrešan", "status": "open", "dateFrom": "2025-04-02"}, ["r3"], id="kombinacija"),
        pytest.param({"sort": "date"}, ["r1", "r2", "r3"], id="sort-najstarije"),
        #* Isti status: novija prijava prva
        pytest.param({"sort": "closed"}, ["r3", "r1", "r2"], id="sort-otvorene-prvo"),
        pytest.param({"sort": "-closed"}, ["r2", "r3", "r1"], id="sort-zatvorene-prvo"),
    ],
)
def test_reports_list_admin_params(admin_api_client, reports, params, expected):
    #* Collation baze (utf8mb4_unicode_ci) ne razlikuje velika i mala slova ni akcente (š = s)
    by_name = dict(zip(["r1", "r2", "r3"], reports))

    rows = admin_api_client.get(LIST_URL, params).json()["results"]

    assert _ids(rows) == [by_name[name].id for name in expected]


def test_reports_list_by_id_of_report_or_receipt(admin_api_client, reports):
    #* Ceo broj je id prijave ili id računa
    r1, r2, r3 = reports
    q = r2.receipt_id
    expected = [r.id for r in (r3, r2, r1) if q in (r.id, r.receipt_id)]

    rows = admin_api_client.get(LIST_URL, {"q": q}).json()["results"]

    assert r2.id in _ids(rows)
    assert _ids(rows) == expected


def test_reports_list_unseen_status_excludes_seen_responses(regular_client, reports):
    r2 = reports[1]
    r2.seen = True
    r2.save(update_fields=["seen"])

    assert regular_client.get(LIST_URL, {"status": "unseen"}).json()["results"] == []
    assert _ids(regular_client.get(LIST_URL, {"status": "closed"}).json()["results"]) == [r2.id]


def test_reports_list_regular_cannot_search_by_username(regular_client, reports):
    #* REGULAR vidi samo svoje prijave; korisničko ime se ne pretražuje (ni sopstveno)
    assert regular_client.get(LIST_URL, {"q": "other"}).json()["results"] == []
    assert regular_client.get(LIST_URL, {"q": "regular"}).json()["results"] == []


def test_reports_list_regular_sees_only_own_reports(regular_client, reports):
    rows = regular_client.get(LIST_URL, {"q": "Pogrešan"}).json()["results"]

    assert _ids(rows) == [reports[0].id]


@pytest.mark.parametrize(
    "params, field",
    [
        pytest.param({"dateFrom": "2025-02-30"}, "dateFrom", id="nepostojeci-datum"),
        pytest.param({"dateFrom": "2025-05-01", "dateTo": "2025-04-01"}, "dateTo", id="od-posle-do"),
        pytest.param({"status": "seen"}, "status", id="nepoznat-status"),
        #* Sortiranje po korisniku i tekstu prijave više ne postoji (lista ga nije nudila)
        pytest.param({"sort": "username"}, "sort", id="sort-korisnik"),
        pytest.param({"sort": "request"}, "sort", id="sort-tekst"),
        pytest.param({"q": "x" * 101}, "q", id="predugacka-pretraga"),
    ],
)
def test_reports_list_with_invalid_params_returns_400(admin_api_client, params, field):
    response = admin_api_client.get(LIST_URL, params)

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == [field]


@pytest.mark.parametrize("q", ["x1", "1%", "%"])
def test_reports_list_search_without_match_finds_nothing(admin_api_client, reports, q):
    assert admin_api_client.get(LIST_URL, {"q": q}).json()["results"] == []


# ----------------------------------------------------------
#  GET /api/reports/<id>/
# ----------------------------------------------------------

def test_report_retrieve_own(regular_client, reports):
    response = regular_client.get(f"/api/reports/{reports[0].id}/")

    assert response.status_code == 200
    assert set(response.json()) == REPORT_FIELDS
    assert response.json()["request"] == "Pogrešan iznos"
    assert response.json()["date"] == "2025-04-01T10:00:00+02:00"
    assert response.json()["username"] == "regular"


def test_report_retrieve_admin_sees_any_report(admin_api_client, reports):
    assert admin_api_client.get(f"/api/reports/{reports[2].id}/").status_code == 200


def test_report_retrieve_unknown_returns_404(regular_client):
    assert regular_client.get("/api/reports/999999/").status_code == 404


def test_report_retrieve_foreign_is_forbidden(regular_client, reports):
    assert regular_client.get(f"/api/reports/{reports[2].id}/").status_code == 404


# ----------------------------------------------------------
#  GET /api/reports/last/
# ----------------------------------------------------------

def test_last_report_for_admin(admin_api_client, reports):
    r3 = reports[2]

    response = admin_api_client.get("/api/reports/last/")

    assert response.status_code == 200
    #* Isti oblik kao GET /api/reports/<id>/
    assert_json(response.json(), {
        "id": r3.id,
        "date": "2025-04-03T12:00:00+02:00",
        "request": "Pogrešan datum",
        "response": None,
        "closed": False,
        "seen": False,
        "receipt": r3.receipt_id,
        "user": r3.user_id,
        "username": "other_regular",
    })
    assert response.json() == admin_api_client.get(f"/api/reports/{r3.id}/").json()


def test_last_report_with_same_date_is_the_last_submitted(admin_api_client, regular_user):
    #* Ranije: WHERE date = MAX(date) i prvi red koji baza vrati (proizvoljan kod istog vremena)
    ReportFactory(receipt__user=regular_user, date=local(2025, 5, 1, 10, 0))
    later = ReportFactory(receipt__user=regular_user, date=local(2025, 5, 1, 10, 0))

    assert admin_api_client.get("/api/reports/last/").json()["id"] == later.id


def test_last_report_without_reports_returns_404(admin_api_client):
    response = admin_api_client.get("/api/reports/last/")

    assert response.status_code == 404
    assert response.json() == {"code": "NOT_FOUND", "detail": "Još nema nijedne prijave."}


def test_last_report_for_regular_returns_403(regular_client):
    assert regular_client.get("/api/reports/last/").status_code == 403


# ----------------------------------------------------------
#  POST /api/reports/
# ----------------------------------------------------------

def test_create_report_for_own_receipt(regular_client, regular_user):
    receipt = ReceiptFactory(user=regular_user)
    #* Isti oblik kao Receipts.tsx
    payload = {"receipt": receipt.id, "request": "Pogrešna cena"}

    response = regular_client.post("/api/reports/", payload, format="json")

    assert response.status_code == 201
    body = response.json()
    assert set(body) == REPORT_FIELDS
    assert (body["user"], body["receipt"], body["request"]) == (regular_user.id, receipt.id, "Pogrešna cena")
    assert (body["closed"], body["seen"], body["response"]) == (False, False, None)
    assert Report.objects.get(id=body["id"]).user == regular_user


def test_create_report_ignores_server_side_fields(regular_client, regular_user, other_regular_user):
    receipt = ReceiptFactory(user=regular_user)
    payload = {
        "receipt": receipt.id, "request": "Pogrešna cena", "date": "2000-01-01 12:00:00", "user": other_regular_user.id,
        "response": "Sam sebi odgovaram", "closed": True, "seen": True,
    }

    response = regular_client.post("/api/reports/", payload, format="json")

    assert response.status_code == 201
    report = Report.objects.get(id=response.json()["id"])
    assert report.user == regular_user
    assert report.date.year != 2000
    assert (report.response, report.closed, report.seen) == (None, False, False)


def test_create_report_without_request_returns_400(regular_client, regular_user):
    receipt = ReceiptFactory(user=regular_user)

    response = regular_client.post("/api/reports/", {"receipt": receipt.id}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"request": ["Polje je obavezno."]}


@pytest.mark.parametrize(("length", "status_code"), [(1000, 201), (1001, 400)])
def test_create_report_request_max_length(regular_client, regular_user, length, status_code):
    receipt = ReceiptFactory(user=regular_user)

    response = regular_client.post("/api/reports/", {"receipt": receipt.id, "request": "a" * length}, format="json")

    assert response.status_code == status_code
    if status_code == 400:
        assert response.json()["fieldErrors"] == {"request": ["Najviše 1000 znakova."]}


@pytest.mark.parametrize("request_text", ["", "   "], ids=["prazno", "razmaci"])
def test_create_report_with_blank_request_returns_400(regular_client, regular_user, request_text):
    receipt = ReceiptFactory(user=regular_user)

    response = regular_client.post("/api/reports/", {"receipt": receipt.id, "request": request_text}, format="json")

    assert response.status_code == 400
    assert response.json()["fieldErrors"] == {"request": ["Polje ne sme biti prazno."]}


def test_create_report_by_admin_returns_403(admin_api_client, regular_user):
    receipt = ReceiptFactory(user=regular_user)

    response = admin_api_client.post("/api/reports/", {"receipt": receipt.id, "request": "x"}, format="json")

    assert response.status_code == 403
    assert not Report.objects.exists()


def test_create_report_for_foreign_receipt_is_rejected(regular_client, other_regular_user):
    receipt = ReceiptFactory(user=other_regular_user)

    response = regular_client.post("/api/reports/", {"receipt": receipt.id, "request": "Tuđi račun"}, format="json")

    #* Tuđi račun se ponaša kao nepostojeći
    assert response.status_code == 400
    assert response.json() == {
        "code": "VALIDATION_ERROR",
        "detail": "Podaci nisu ispravni.",
        "fieldErrors": {"receipt": ["Izabrani podatak ne postoji."]},
    }
    assert not Report.objects.filter(receipt=receipt).exists()


def test_create_report_date_is_set_by_server(regular_client, regular_user):
    receipt = ReceiptFactory(user=regular_user)

    response = regular_client.post("/api/reports/", {"receipt": receipt.id, "request": "Bez datuma"}, format="json")

    assert response.status_code == 201
    #* Trenutak podnošenja (u bazi UTC), bez mikrosekundi
    report_date = Report.objects.get(id=response.json()["id"]).date
    assert report_date.microsecond == 0
    assert abs(report_date - timezone.now()) < dt.timedelta(minutes=1)


# ----------------------------------------------------------
#  PUT /api/reports/<id>/
# ----------------------------------------------------------

def test_admin_responds_to_report(admin_api_client, reports):
    r1 = reports[0]
    #* Isti oblik kao Reports.tsx (odgovor administratora)
    payload = {
        "date": "2025-04-01T10:00:00Z",
        "request": r1.request,
        "response": "Hvala, ispravljeno.",
        "closed": True,
        "seen": False,
        "receipt": r1.receipt_id,
        "user": r1.user_id,
    }

    response = admin_api_client.put(f"/api/reports/{r1.id}/", payload, format="json")

    assert response.status_code == 200
    assert set(response.json()) == REPORT_FIELDS
    r1.refresh_from_db()
    assert (r1.response, r1.closed, r1.seen) == ("Hvala, ispravljeno.", True, False)


def test_admin_response_changes_only_response_and_closed(admin_api_client, reports, other_regular_user):
    r2 = reports[1]
    r2.seen = True
    r2.save()
    original = (r2.date, r2.request, r2.receipt_id, r2.user_id)
    payload = {
        "date": "2000-01-01T00:00:00Z", "request": "Izmenjeno", "response": "Novi odgovor", "closed": True,
        "seen": True, "receipt": reports[2].receipt_id, "user": other_regular_user.id,
    }

    response = admin_api_client.put(f"/api/reports/{r2.id}/", payload, format="json")

    assert response.status_code == 200
    r2.refresh_from_db()
    assert (r2.date, r2.request, r2.receipt_id, r2.user_id) == original
    #* Nov odgovor korisnik još nije video
    assert (r2.response, r2.closed, r2.seen) == ("Novi odgovor", True, False)


@pytest.mark.parametrize("payload", [{}, {"response": ""}, {"closed": True}], ids=["prazno", "prazan-odgovor", "bez-odgovora"])
def test_update_report_without_response_returns_400(admin_api_client, reports, payload):
    response = admin_api_client.put(f"/api/reports/{reports[0].id}/", payload, format="json")

    assert response.status_code == 400
    assert list(response.json()["fieldErrors"]) == ["response"]


@pytest.mark.parametrize(("length", "status_code"), [(1000, 200), (1001, 400)])
def test_update_report_response_max_length(admin_api_client, reports, length, status_code):
    response = admin_api_client.put(f"/api/reports/{reports[0].id}/", {"response": "a" * length}, format="json")

    assert response.status_code == status_code
    if status_code == 400:
        assert response.json()["fieldErrors"] == {"response": ["Najviše 1000 znakova."]}


def test_update_unknown_report_returns_404(admin_api_client):
    assert admin_api_client.put("/api/reports/999999/", {"response": "x"}, format="json").status_code == 404


def test_regular_cannot_update_foreign_report(regular_client, reports):
    r3 = reports[2]
    payload = {
        "date": "2025-04-03T12:00:00Z", "request": "Izmenjeno", "response": None, "closed": False,
        "seen": False, "receipt": r3.receipt_id, "user": r3.user_id,
    }

    response = regular_client.put(f"/api/reports/{r3.id}/", payload, format="json")

    assert response.status_code == 403
    r3.refresh_from_db()
    assert r3.request == "Pogrešan datum"


def test_regular_cannot_respond_to_or_close_own_report(regular_client, reports):
    r1 = reports[0]
    payload = {
        "date": "2025-04-01T10:00:00Z", "request": r1.request, "response": "Sam sebi odgovaram", "closed": True,
        "seen": True, "receipt": r1.receipt_id, "user": r1.user_id,
    }

    response = regular_client.put(f"/api/reports/{r1.id}/", payload, format="json")

    assert response.status_code == 403
    r1.refresh_from_db()
    assert (r1.response, r1.closed) == (None, False)


# ----------------------------------------------------------
#  PUT /api/reports/<id>/seen/
# ----------------------------------------------------------

def test_set_seen_on_own_report(regular_client, reports):
    r2 = reports[1]

    response = regular_client.put(f"/api/reports/{r2.id}/seen/")

    assert response.status_code == 200
    assert response.json()["seen"] is True
    r2.refresh_from_db()
    assert r2.seen is True


def test_set_seen_by_admin_returns_403(admin_api_client, reports):
    assert admin_api_client.put(f"/api/reports/{reports[1].id}/seen/").status_code == 403


def test_set_seen_on_foreign_report_is_forbidden(regular_client, reports):
    r3 = reports[2]

    response = regular_client.put(f"/api/reports/{r3.id}/seen/")

    assert response.status_code == 404
    r3.refresh_from_db()
    assert r3.seen is False


# ----------------------------------------------------------
#  DELETE /api/reports/<id>/
# ----------------------------------------------------------

def test_regular_deletes_own_report(regular_client, reports):
    assert regular_client.delete(f"/api/reports/{reports[0].id}/").status_code == 204
    assert not Report.objects.filter(id=reports[0].id).exists()


def test_regular_cannot_delete_foreign_report(regular_client, reports):
    assert regular_client.delete(f"/api/reports/{reports[2].id}/").status_code == 404
    assert Report.objects.filter(id=reports[2].id).exists()


def test_admin_deletes_any_report(admin_api_client, reports):
    assert admin_api_client.delete(f"/api/reports/{reports[2].id}/").status_code == 204
    assert not Report.objects.filter(id=reports[2].id).exists()


def test_delete_unknown_report_returns_404(admin_api_client):
    assert admin_api_client.delete("/api/reports/999999/").status_code == 404


@pytest.mark.parametrize("reports_count", [1, 12])
def test_reports_list_query_count_does_not_depend_on_rows(admin_api_client, regular_user, django_assert_num_queries, reports_count):
    #* Prijava + COUNT + stranica; korisničko ime podnosioca je u istom upitu (ranije zahtev po kartici)
    for i in range(reports_count):
        ReportFactory(receipt__user=regular_user, date=local(2025, 4, 1 + i, 10, 0))

    with django_assert_num_queries(3):
        rows = admin_api_client.get(LIST_URL, {"q": "a", "status": "open"}).json()["results"]

    assert [row["username"] for row in rows] == ["regular"] * reports_count
