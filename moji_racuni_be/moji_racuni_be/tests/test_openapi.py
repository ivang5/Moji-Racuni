"""
OpenAPI šema (drf-spectacular): generiše se bez upozorenja, ispravna je i odgovara fajlu openapi.yaml
iz kog FE generiše TypeScript tipove (npm run gen:api).
"""
from pathlib import Path

import pytest
from django.conf import settings
from django.core.management import call_command

SCHEMA_FILE = Path(settings.BASE_DIR) / "openapi.yaml"


def test_openapi_schema_has_no_warnings_and_is_up_to_date(tmp_path):
    generated = tmp_path / "openapi.yaml"

    #* --fail-on-warn: svako upozorenje ili greška pri generisanju obara test
    call_command("spectacular", "--validate", "--fail-on-warn", "--file", str(generated))

    assert generated.read_text() == SCHEMA_FILE.read_text(), (
        "openapi.yaml nije ažuran: python manage.py spectacular --file openapi.yaml, pa u FE-u npm run gen:api"
    )


@pytest.mark.django_db
def test_schema_is_served_to_logged_in_user(regular_client):
    response = regular_client.get("/api/schema/")

    assert response.status_code == 200
    assert response["Content-Type"].startswith("application/vnd.oai.openapi")
    assert b"/api/stats/summary/" in response.content
