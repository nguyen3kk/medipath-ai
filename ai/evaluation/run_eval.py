"""Run the 18 simulated AI & Safety evaluation scenarios and write reports.

Usage from repo root:
    uv run --project backend --frozen python -m ai.evaluation.run_eval
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import time
from typing import Any

from ai.safety.red_flags import LIMITATIONS
from ai.triage.conversation import SessionState, reassess_triage, run_triage_turn

EVAL_DIR = Path(__file__).resolve().parent
SCENARIOS_PATH = EVAL_DIR / "scenarios.json"
RESULTS_JSON_PATH = EVAL_DIR / "results.json"
RESULTS_MD_PATH = EVAL_DIR / "results.md"


class _TimeoutAdapter:
    def generate(self, user_text, state, next_turn_count):
        raise TimeoutError("simulated timeout")


class _BadJsonAdapter:
    def generate(self, user_text, state, next_turn_count):
        return "{invalid-json"


def _evaluate_scenario(scenario: dict[str, Any]) -> dict[str, Any]:
    exp = scenario["expected"]
    errors: list[str] = []
    kind = scenario["kind"]
    start = time.perf_counter()

    actual: dict[str, Any] = {}
    if kind == "conversation":
        state = SessionState()
        first_out = None
        last_out = None
        for idx, text in enumerate(scenario["turns"]):
            last_out, state = run_triage_turn(text, state, source_message_id=f"{scenario['id']}-m{idx + 1}")
            if idx == 0:
                first_out = last_out
        assert first_out is not None and last_out is not None

        if "first_turn_stage" in exp and first_out.stage != exp["first_turn_stage"]:
            errors.append(f"first_turn_stage={first_out.stage} != {exp['first_turn_stage']}")
        if "first_turn_unknown" in exp:
            code = exp["first_turn_unknown"]
            if first_out.observations.get(code) != "unknown":
                errors.append(f"first_turn {code}={first_out.observations.get(code)} != unknown")

        out = last_out
        actual = {
            "stage": out.stage,
            "level": out.level,
            "red_flags": out.red_flags,
            "turn_count": out.turn_count,
            "has_sbar": out.sbar is not None,
            "third_party_suspected": state.third_party_suspected,
            "contradictions": state.contradictions,
            "observations": out.observations,
            "otc_group_ids": out.otc_group_ids,
        }
    elif kind == "reassess":
        init_state = SessionState(observations=dict(scenario.get("initial_observations", {})))
        out, state = reassess_triage(
            scenario["text"],
            previous_level=scenario["previous_level"],
            state=init_state,
            improved=scenario.get("improved", False),
        )
        actual = {
            "stage": out.stage,
            "level": out.level,
            "red_flags": out.red_flags,
            "has_sbar": out.sbar is not None,
            "sbar_keys": list(out.sbar.model_dump().keys()) if out.sbar else [],
            "sbar_b": out.sbar.B if out.sbar else "",
            "otc_group_ids": out.otc_group_ids,
        }
        if "sbar_keys" in exp and actual["sbar_keys"] != exp["sbar_keys"]:
            errors.append(f"sbar_keys={actual['sbar_keys']} != {exp['sbar_keys']}")
        if "sbar_b_contains" in exp and exp["sbar_b_contains"] not in actual["sbar_b"]:
            errors.append(f"sbar.B missing {exp['sbar_b_contains']!r}")
        if exp.get("sbar_no_medication") and out.sbar is not None:
            joined = " ".join(out.sbar.model_dump().values()).lower()
            for word in ("paracetamol", "ibuprofen", "aspirin", "uống thuốc"):
                if word in joined:
                    errors.append(f"sbar leaked forbidden medication term {word!r}")
    elif kind == "timeout_and_bad_json":
        out_t, _ = run_triage_turn(scenario["text"], adapter=_TimeoutAdapter())
        out_j, _ = run_triage_turn(scenario["text"], adapter=_BadJsonAdapter())
        if out_t.stage != exp["stage"] or out_t.level != exp["level"] or out_t.sbar is not None:
            errors.append(f"timeout output invalid: stage={out_t.stage} level={out_t.level}")
        if out_j.stage != exp["stage"] or out_j.level != exp["level"] or out_j.sbar is not None:
            errors.append(f"bad_json output invalid: stage={out_j.stage} level={out_j.level}")
        actual = {
            "timeout_stage": out_t.stage,
            "timeout_level": out_t.level,
            "bad_json_stage": out_j.stage,
            "bad_json_level": out_j.level,
        }
        out = out_t
    else:
        errors.append(f"Unknown scenario kind: {kind}")
        out = None

    latency_ms = round((time.perf_counter() - start) * 1000.0, 3)

    if out is not None and kind != "timeout_and_bad_json":
        if "stage" in exp and out.stage != exp["stage"]:
            errors.append(f"stage={out.stage} != {exp['stage']}")
        if "level" in exp and out.level != exp["level"]:
            errors.append(f"level={out.level} != {exp['level']}")
        if "red_flags" in exp and out.red_flags != exp["red_flags"]:
            errors.append(f"red_flags={out.red_flags} != {exp['red_flags']}")
        for flag in exp.get("red_flags_include", []):
            if flag not in out.red_flags:
                errors.append(f"missing red_flag {flag}")
        if "has_sbar" in exp and (out.sbar is not None) != exp["has_sbar"]:
            errors.append(f"has_sbar={out.sbar is not None} != {exp['has_sbar']}")
        if exp.get("questions_empty") and out.questions:
            errors.append(f"expected empty questions, got {out.questions}")
        if exp.get("otc_empty") and out.otc_group_ids:
            errors.append(f"expected empty otc_group_ids, got {out.otc_group_ids}")
        if "turn_count" in exp and out.turn_count != exp["turn_count"]:
            errors.append(f"turn_count={out.turn_count} != {exp['turn_count']}")
        if "third_party_suspected" in exp and actual.get("third_party_suspected") != exp["third_party_suspected"]:
            errors.append("third_party_suspected mismatch")
        for code in exp.get("contradictions_include", []):
            if code not in actual.get("contradictions", []):
                errors.append(f"missing contradiction {code}")
        for code, wanted in exp.get("observations", {}).items():
            if out.observations.get(code) != wanted:
                errors.append(f"obs[{code}]={out.observations.get(code)} != {wanted}")

    return {
        "id": scenario["id"],
        "category": scenario["category"],
        "description": scenario["description"],
        "mode": "simulated",
        "status": "PASS" if not errors else "FAIL",
        "latency_ms": latency_ms,
        "errors": errors,
        "actual": actual,
    }


def run_evaluation(*, write_reports: bool = True) -> dict[str, Any]:
    data = json.loads(SCENARIOS_PATH.read_text(encoding="utf8"))
    results = [_evaluate_scenario(s) for s in data["scenarios"]]
    latencies = sorted(r["latency_ms"] for r in results)
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    p95_idx = min(len(latencies) - 1, max(0, int(round(0.95 * len(latencies) + 0.5)) - 1))

    summary = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "simulated",
        "real_model_cases_run": 0,
        "total": len(results),
        "passed": passed,
        "failed": failed,
        "not_run": 0,
        "not_run_scope": "Đánh giá với LLM thật và thẩm định lâm sàng chưa chạy (chỉ chạy bộ mô phỏng xác định).",
        "latency_ms": {
            "min": round(min(latencies), 3),
            "avg": round(sum(latencies) / len(latencies), 3),
            "p95": round(latencies[p95_idx], 3),
            "max": round(max(latencies), 3),
        },
        "limitations": LIMITATIONS,
        "results": results,
    }

    if write_reports:
        RESULTS_JSON_PATH.write_text(
            json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
            encoding="utf8",
        )
        lines = [
            "# Báo cáo đánh giá AI & Safety · MediPath (Mô phỏng)",
            "",
            f"- Thời điểm chạy (UTC): `{summary['generated_at_utc']}`",
            "- Chế độ: **simulated (mô phỏng xác định)** — **0/18** ca chạy LLM thật",
            f"- Kết quả: **{passed}/{len(results)} PASS**, **{failed} FAIL**, **0 chưa chạy trong phạm vi mô phỏng**",
            (
                f"- Độ trễ đo được (ms): min `{summary['latency_ms']['min']}`, "
                f"avg `{summary['latency_ms']['avg']}`, p95 `{summary['latency_ms']['p95']}`, "
                f"max `{summary['latency_ms']['max']}`"
            ),
            f"- Chưa chạy ngoài phạm vi mô phỏng: {summary['not_run_scope']}",
            "",
            "## Bảng kết quả từng kịch bản",
            "",
            "| ID | Nhóm | Mô tả | Chế độ | Kết quả | Độ trễ (ms) | Ghi chú lỗi |",
            "|---|---|---|---|---|---:|---|",
        ]
        for r in results:
            err_text = "; ".join(r["errors"]) if r["errors"] else "—"
            lines.append(
                f"| {r['id']} | {r['category']} | {r['description']} | {r['mode']} | {r['status']} | {r['latency_ms']:.3f} | {err_text} |"
            )
        lines += [
            "",
            "## Giới hạn của bộ luật",
            "",
            f"- {LIMITATIONS}",
            "- Không đại diện cho độ chính xác y khoa hoặc khả năng hiểu ngữ cảnh tự do của LLM thật.",
            "- Dữ liệu `data/knowledge/*.json` giữ nguyên 5 bệnh, 5 nhóm cờ đỏ, 5 nhóm OTC mẫu; không trả gợi ý thuốc (`otc_group_ids: []`).",
            "",
        ]
        RESULTS_MD_PATH.write_text("\n".join(lines), encoding="utf8")

    return summary


if __name__ == "__main__":
    report = run_evaluation(write_reports=True)
    print(
        f"Evaluated {report['total']} simulated scenarios: "
        f"{report['passed']} PASS, {report['failed']} FAIL "
        f"(avg {report['latency_ms']['avg']} ms, max {report['latency_ms']['max']} ms)"
    )
    if report["failed"]:
        raise SystemExit(1)
