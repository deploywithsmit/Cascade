from datetime import UTC, datetime, timedelta

import pytest

from cascade.savings import validate
from cascade.twin import analyze


def test_partial_rates():
    now = datetime.now(UTC)
    data = {
        "city": "Pune",
        "currency": "INR",
        "as_of": now.isoformat(),
        "rates": {"immediate_rs": 20000},
    }
    rates = validate(data, now)
    assert analyze(0, rates=rates)["savings"] == analyze(0)["savings"] + 5000
    with pytest.raises(ValueError):
        validate(data, now + timedelta(days=31))
    data["rates"]["immediate_rs"] = -1
    with pytest.raises(ValueError):
        validate(data, now)
