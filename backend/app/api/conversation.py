"""Synthetic conversation. Only predefined fixtures reach the adapter."""
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import select

from typing import Literal
from pydantic import BaseModel, Field
from ai.triage.demo import decide
from ai.triage.catalog import fixture_flags

try:
    from ai.triage.conversation import SessionState, run_triage_turn
    from ai.triage.schemas import TriageTurnOutput
except ModuleNotFoundError as exc:
    if exc.name != "ai.triage.conversation":
        raise
    run_triage_turn = None
    TriageTurnOutput = None

from backend.app.schemas.conversation import Message

router = APIRouter()

# Fixed synthetic utterances from P1's conversation tests.
FIXTURES = {
    "home": "Em bị đau họng nhẹ, sổ mũi trong, không sốt từ sáng nay.",
    "pharmacy": "Tôi bị ho khan, ngạt mũi nhẹ 2 ngày, muốn hỏi mua thuốc hỗ trợ.",
    "handoff": "Tôi bị sốt 39 độ 2 ngày nay, đau đầu và nhức mỏi người.",
    "alert": "Tôi đang đau tức ngực dữ dội lan lên tay trái, khó thở và vã mồ hôi.",
}
ANSWERS = {
    "present": "Có chấm xuất huyết",
    "absent": "Không có chấm xuất huyết",
    "unknown": "Chưa rõ có chấm xuất huyết",
}


class Turn(BaseModel):
    stage: Literal["classified", "questioning", "emergency", "unavailable"]
    level: Literal["self_care", "pharmacist", "doctor", "emergency"] | None = None
    questions: list[str] = Field(default_factory=list, max_length=2)
    observations: dict[str, Literal["present", "absent", "unknown"]] = {}
    observation_details: dict[str, dict] = {}
    red_flags: list[str] = []
    action_messages: list[str] = []
    otc_group_ids: list[str] = Field(default_factory=list, max_length=0)
    sbar: dict[str, str] | None = None
    turn_count: int = Field(default=0, ge=0, le=5)
    max_turns: int = Field(default=5, ge=1, le=5)
    synthetic: Literal[True] = True
    clinical_use: Literal[False] = False
    disclaimer: str = "MediPath chỉ hỗ trợ sàng lọc sơ bộ, không thay thế chẩn đoán hay đơn thuốc của bác sĩ."
    reason: str | None = None


class Reply(Turn):
    episode_id: str
    session_id: str
    assessment_id: str | None


def resume(c, body):
    from backend.app import main

    sessions, episodes, messages = (main.t[n] for n in ("triage_sessions", "episodes", "messages"))
    row = c.execute(
        select(sessions.c.episode_id, sessions.c.status, episodes.c.chief_complaint)
        .join(episodes).where(sessions.c.id == body.session_id,
                              sessions.c.user_id == main.USER, episodes.c.user_id == main.USER)
        .with_for_update()
    ).first()
    if not row:
        raise HTTPException(404)
    if row.status != "collecting" or row.chief_complaint != body.case:
        raise HTTPException(409)
    if run_triage_turn is None:
        raise HTTPException(409)
    states = c.scalars(select(messages.c.content).where(
        messages.c.session_id == body.session_id, messages.c.sender == "system"))
    state = max(map(SessionState.model_validate_json, states), key=lambda s: s.turn_count, default=None)
    if not state or state.turn_count >= 5:
        raise HTTPException(409)
    return row.episode_id, state


@router.post("/triage/message", responses={503: {"model": Turn}})
def message(body: Message) -> Reply:
    from backend.app import main

    with main.engine.begin() as c:
        sid, mid = body.session_id or main.uid(), main.uid()
        if body.session_id:
            eid, state = resume(c, body)
            text = ANSWERS[body.answer]
        else:
            eid, state, text = main.uid(), None, FIXTURES[body.case]
        flags = fixture_flags(text)
        if flags or body.case == "alert":
            out = Turn(stage="emergency", red_flags=flags, turn_count=1, **decide("alert"))
        else:
            try:
                if run_triage_turn is None:
                    raise ValueError("Missing adapter")
                previous = state.turn_count if state else 0
                result, updated = run_triage_turn(text, state, source_message_id=mid)
                payload = result.model_dump()
                checked = TriageTurnOutput.model_validate(payload)
                out = Turn.model_validate(checked.model_dump())
                if (out.stage == "unavailable" or out.turn_count != previous + 1
                        or updated.turn_count != out.turn_count
                        or (out.stage == "questioning" and out.turn_count >= out.max_turns)):
                    raise ValueError("Invalid turn")
            except (ValueError, TypeError, AttributeError, TimeoutError, RuntimeError):
                failure = Turn(stage="unavailable", reason="adapter_unavailable")
                return JSONResponse(failure.model_dump(mode="json"), status_code=503)

        def save(table, **values):
            c.execute(main.t[table].insert().values(**values))

        sessions = main.t["triage_sessions"]
        status = {"questioning": "collecting", "emergency": "escalated",
                  "classified": "classified"}[out.stage]
        if not body.session_id:
            save("episodes", id=eid, user_id=main.USER, title="Demo", chief_complaint=body.case)
            save("triage_sessions", id=sid, user_id=main.USER, episode_id=eid, status=status)
        else:
            c.execute(sessions.update().where(sessions.c.id == sid).values(status=status))
        save("messages", id=mid, session_id=sid, sender="user", content=text)
        save("messages", id=main.uid(), session_id=sid, sender="assistant",
             content=out.model_dump_json())
        if not out.level:
            save("messages", id=main.uid(), session_id=sid, sender="system",
                 content=updated.model_dump_json())
        for code, presence in out.observations.items():
            detail = out.observation_details.get(code)
            if detail and detail.get("source_message_id") not in (None, mid):
                continue
            save("symptoms", id=main.uid(), session_id=sid, source_message_id=mid,
                 name=code, presence=presence, severity=detail.get("severity") if detail else None)
        aid = None
        if out.level:
            aid = main.uid()
            main.finish(c, eid, sid, aid, out.model_dump(exclude={"red_flags"}), out.red_flags, [])
        return Reply(**out.model_dump(), episode_id=eid, session_id=sid, assessment_id=aid)
