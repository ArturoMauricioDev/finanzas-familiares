import re
from pathlib import Path

import pytest
from app.main import app

CONTRACT_PATH = (
    Path(__file__).resolve().parents[2]
    / "specs"
    / "004-registro-gastos-ingresos"
    / "contracts"
    / "openapi.yaml"
)

ENDPOINT_RE = re.compile(r"^### (GET|POST|PATCH|DELETE) (/\S*)$", re.MULTILINE)


def test_finance_contract_endpoints_exist_in_app() -> None:
    if not CONTRACT_PATH.exists():
        pytest.skip("specs/ no está montado en el contenedor de pruebas")
    contract = CONTRACT_PATH.read_text(encoding="utf-8")
    documented = {
        f"/api/v1{path}" for _, path in ENDPOINT_RE.findall(contract)
    }

    implemented = set(app.openapi()["paths"])

    assert documented, "el contrato no declara endpoints"
    assert documented <= implemented, (
        "endpoints documentados sin implementación: "
        f"{sorted(documented - implemented)}"
    )