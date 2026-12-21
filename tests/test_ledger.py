from datetime import date

from google.genai import types

from cascade.ledger import FLASH, PRO, Ledger, rates


def test_redirected_pro_pricing_boundary():
    assert rates("gemini-3.8-flash", date(2026, 12, 31)) == (750, 75, 3750)
    assert rates("gemini-3.8-flash", date(2027, 1, 1)) == (1500, 150, 7500)


def test_returned_version_and_unpriced_calls(tmp_path):
    ledger = Ledger(tmp_path / "test.sqlite")
    task_id = ledger.start()
    for version in ("models/gemini-3.5-flash-lite-001", "unknown"):
        ledger.record_call(
            task_id,
            "coordinator",
            PRO,
            types.GenerateContentResponse(
                model_version=version,
                usage_metadata={
                    "prompt_token_count": 10,
                    "candidates_token_count": 3,
                    "thoughts_token_count": 2,
                },
            ),
        )
    ledger.record_call(task_id, "water", FLASH, types.GenerateContentResponse())
    report = ledger.summary()
    assert report["unpriced_calls"] == 2
    assert report["total_estimated_usd"] == (10 * 300 + 5 * 2500) / 1e9
