"""
Testovi: stavke računa. Stavke se čitaju samo kao deo detalja računa (GET /api/receipts/<id>/);
statistika stavki je u test_api_statistics.py, unos u test_api_receipt_import.py.
"""
from decimal import Decimal

import pytest

from receipt.tests.factories import ItemFactory

pytestmark = pytest.mark.django_db


@pytest.fixture
def own_item(regular_user):
    return ItemFactory(
        receipt__user=regular_user, name="mleko", measurementUnit="L", vatType=10, price=Decimal("120.00"), quantity=Decimal("2.000")
    )


@pytest.fixture
def foreign_item(other_regular_user):
    return ItemFactory(receipt__user=other_regular_user, name="tuđa stavka", price=Decimal("99.00"))


# ----------------------------------------------------------
#  Uklonjeni endpoint-i: /api/items/... (stavke su deo detalja računa)
# ----------------------------------------------------------

@pytest.mark.parametrize("client_fixture", ["regular_client", "admin_api_client"])
@pytest.mark.parametrize("item_fixture", ["own_item", "foreign_item"])
def test_item_endpoints_are_removed(request, client_fixture, item_fixture):
    #* Ranije: GET /api/items/<receipt_id>/receipt/ (stavke računa), /api/items/most-valuable/, /most-items/
    client = request.getfixturevalue(client_fixture)
    item = request.getfixturevalue(item_fixture)

    assert client.get("/api/items/").status_code == 404
    assert client.get(f"/api/items/{item.id}/").status_code == 404
    assert client.get(f"/api/items/{item.receipt_id}/receipt/").status_code == 404
    assert client.put(f"/api/items/{item.id}/", {"price": "0.01"}, format="json").status_code == 404
    item.refresh_from_db()
    assert item.price != Decimal("0.01")


# ----------------------------------------------------------
#  Stavke u detalju računa
# ----------------------------------------------------------

def test_items_of_own_receipt_in_receipt_detail(regular_client, own_item):
    second = ItemFactory(receipt=own_item.receipt, name="hleb")

    response = regular_client.get(f"/api/receipts/{own_item.receipt_id}/")

    assert response.status_code == 200
    items = response.json()["items"]
    #* Redom kao na računu (po id-ju); DECIMAL je broj
    assert [i["id"] for i in items] == [own_item.id, second.id]
    assert items[0] == {
        "id": own_item.id,
        "measurementUnit": "L",
        "vatType": 10,
        "name": "mleko",
        "price": 120.0,
        "quantity": 2.0,
    }


def test_items_of_foreign_receipt_are_not_visible(regular_client, foreign_item):
    assert regular_client.get(f"/api/receipts/{foreign_item.receipt_id}/").status_code == 404


def test_admin_sees_items_of_any_receipt(admin_api_client, foreign_item):
    response = admin_api_client.get(f"/api/receipts/{foreign_item.receipt_id}/")

    assert response.status_code == 200
    assert [i["id"] for i in response.json()["items"]] == [foreign_item.id]
