"""Pytest wrapper guaranteeing the 18 simulated evaluation scenarios pass."""

from ai.evaluation.run_eval import run_evaluation


def test_simulated_evaluation_suite_passes():
    summary = run_evaluation(write_reports=False)
    assert summary["mode"] == "simulated"
    assert summary["real_model_cases_run"] == 0
    assert summary["total"] == 18
    assert summary["failed"] == 0
    assert summary["passed"] == 18
