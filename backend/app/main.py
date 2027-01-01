"""Local synthetic demo. No real accounts or medical recommendations."""

import hashlib, os, secrets, time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from uuid import uuid4, UUID
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import create_engine, select, func
from ai.triage.demo import Scenario, decide
from ai.triage.catalog import load, fixture_flags
from .models.tables import bootstrap
from .api.conversation import FIXTURES, router
from ai.triage.conversation import SessionState, reassess_triage
from ai.triage.schemas import TriageTurnOutput

engine = create_engine(os.getenv("DATABASE_URL") or "sqlite:///medipath-v2.db")
USER = "11111111-1111-1111-1111-111111111111"


def uid():
    return str(uuid4())


def digest(x):
    return hashlib.sha256(x.encode()).hexdigest()


def now():
    return datetime.fromtimestamp(time.time(), timezone.utc)


@asynccontextmanager
async def lifespan(app):
    global t, symptoms, shares
    if os.getenv("APP_ENV", "development") != "development":
        raise RuntimeError("Local demo only")
    load()
    t = bootstrap(engine)
    symptoms, shares = t["symptoms"], t["record_shares"]
    yield
    engine.dispose()


app = FastAPI(title="MediPath | Local demo", lifespan=lifespan)
app.include_router(router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type"],
)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")
    case: Scenario


class Reassessment(Input):
    improved: StrictBool = False
    expected_seq: int | None = Field(default=None, strict=True, ge=1)


def owned(c, eid):
    try:
        eid = str(UUID(str(eid)))
    except ValueError:
        raise HTTPException(404)
    e = t["episodes"]
    if not c.scalar(
        select(e.c.id).where(e.c.id == eid, e.c.user_id == USER).with_for_update()
    ):
        raise HTTPException(404)


def history(c, eid):
    s, a = t["triage_sessions"], t["assessments"]
    q = (
        select(
            a.c.seq,
            a.c.id.label("assessment_id"),
            a.c.care_level.label("level"),
            a.c.doctor_handoff_summary.label("sbar"),
        )
        .select_from(s.join(a))
        .where(s.c.episode_id == eid)
        .order_by(a.c.seq)
    )
    return [dict(row) for row in c.execute(q).mappings()]


def previous_chat(c, assessment_id):
    # Each completed chat has exactly one final assistant turn. Earlier turns
    # can share a timestamp, so do not rely on insertion order or UUID order.
    messages, assessments = t["messages"], t["assessments"]
    contents = c.scalars(
        select(messages.c.content)
        .join(assessments, assessments.c.session_id == messages.c.session_id)
        .where(assessments.c.id == assessment_id, messages.c.sender == "assistant")
    )
    for content in contents:
        turn = TriageTurnOutput.model_validate_json(content)
        if turn.stage in ("classified", "emergency"):
            return turn
    return None


def record(c, eid, case, prior, improved=False):
    sid, aid, mid = uid(), uid(), uid()
    text = FIXTURES["alert"] if case == "alert" else "demo"
    flags = fixture_flags(text)
    previous = previous_chat(c, prior[-1]["assessment_id"]) if prior else None
    turn = None
    if previous:
        state = SessionState(
            observations=previous.observations,
            observation_details=previous.observation_details,
            red_flags=previous.red_flags,
        )
        turn, _ = reassess_triage(
            text, prior[-1]["level"], state, improved=improved, source_message_id=mid
        )
        flags = turn.red_flags
        result = turn.model_dump(include={"level", "observations", "sbar"})
    else:
        result = decide("alert" if flags else case, prior[-1]["level"] if prior else None)
        if improved and not flags and case != "alert":
            result["level"] = prior[-1]["level"]
            result["sbar"] = prior[-1]["sbar"]
    level = result["level"]

    def save(table, **fields):
        c.execute(t[table].insert().values(**fields))

    save(
        "triage_sessions",
        id=sid,
        user_id=USER,
        episode_id=eid,
        status="escalated" if level == "emergency" else "classified",
    )
    save("messages", id=mid, session_id=sid, sender="user", content="fixture:" + case)
    if turn:
        save("messages", id=uid(), session_id=sid, sender="assistant", content=turn.model_dump_json())
    for code, presence in result["observations"].items():
        detail = turn.observation_details.get(code) if turn else None
        if detail and detail.source_message_id not in (None, mid):
            # The observation is carried forward, not a new user assertion.
            continue
        save(
            "symptoms",
            id=uid(),
            session_id=sid,
            source_message_id=mid,
            name=code,
            presence=presence,
        )
    return finish(c, eid, sid, aid, result, flags, prior, improved)


def finish(c, eid, sid, aid, result, flags, prior, improved=False):
    def save(table, **fields):
        c.execute(t[table].insert().values(**fields))

    level = result["level"]
    p = t["health_profiles"]
    profile = dict(c.execute(select(p).where(p.c.user_id == USER)).mappings().one())
    profile["user_id"] = str(profile["user_id"])
    profile["updated_at"] = profile["updated_at"].isoformat()
    save(
        "assessments",
        id=aid,
        session_id=sid,
        seq=len(prior) + 1,
        care_level=level,
        health_profile_snapshot=profile,
        doctor_handoff_summary=result["sbar"],
        red_flags=flags,
        model_version="demo-v2",
        protocol_id="cccccccc-cccc-cccc-cccc-ccccccccccc1",
    )
    action = {
        "self_care": "self_care_guide",
        "pharmacist": "pharmacy_connect",
        "doctor": "doctor_booking",
        "emergency": "emergency_alert",
    }[level]
    save("care_actions", id=uid(), assessment_id=aid, type=action)
    if prior:
        act = t["care_actions"]
        old = c.scalar(
            select(act.c.id).where(act.c.assessment_id == prior[-1]["assessment_id"])
        )
        save(
            "follow_up_logs",
            id=uid(),
            episode_id=eid,
            session_id=sid,
            care_action_id=old,
            improved=improved,
            note="simulated_48h",
        )
    if result["sbar"]:
        save("doctor_reviews", id=uid(), assessment_id=aid, status="pending")
    return dict(
        episode_id=eid,
        session_id=sid,
        assessment_id=aid,
        seq=len(prior) + 1,
        red_flags=flags,
        **result,
    )


@app.get("/health")
def health():
    with engine.connect() as c:
        c.execute(select(1))
    return {"mode": "synthetic"}


@app.get("/knowledge/summary")
def summary():
    a, b, d = load()
    return dict(conditions=len(a), rules=len(b), groups=len(d), clinical_use=False)


@app.get("/providers")
def providers():
    p = t["providers"]
    with engine.connect() as c:
        return [
            dict(x)
            for x in c.execute(
                select(p.c.id, p.c.name, p.c.type, p.c.has_emergency).order_by(p.c.id)
            ).mappings()
        ]


@app.get("/episodes")
def episodes(include_details: bool = False):
    e = t["episodes"]
    with engine.connect() as c:
        rows = []
        for eid in c.scalars(
            select(e.c.id).where(e.c.user_id == USER).order_by(e.c.id)
        ):
            h = history(c, eid)
            rows.append(
                dict(
                    episode_id=eid,
                    session_count=len(h),
                    latest_level=h[-1]["level"] if h else None,
                )
            )
            if include_details:
                logs = t["follow_up_logs"]
                sessions = t["triage_sessions"]
                assessments = t["assessments"]
                timeline = c.execute(
                    select(assessments.c.seq, logs.c.improved)
                    .select_from(logs.join(sessions).join(assessments))
                    .where(logs.c.episode_id == eid, sessions.c.episode_id == eid)
                )
                by_seq = dict(timeline.all())
                rows[-1]["history"] = [
                    item | {"improved": by_seq.get(item["seq"])} for item in h
                ]
                rows[-1]["shares"] = [
                    dict(item) for item in c.execute(
                        select(shares.c.id, shares.c.expires_at, shares.c.revoked_at)
                        .where(shares.c.episode_id == eid, shares.c.user_id == USER)
                    ).mappings()
                ]
        return rows


@app.post("/triage/start", status_code=201)
def start(body: Input):
    with engine.begin() as c:
        eid = uid()
        c.execute(
            t["episodes"]
            .insert()
            .values(id=eid, user_id=USER, title="Demo", chief_complaint=body.case)
        )
        return record(c, eid, body.case, [])


@app.post("/triage/{eid}/reassess")
def reassess(eid: str, body: Reassessment):
    with engine.begin() as c:
        owned(c, eid)
        prior = history(c, eid)
        if not prior or body.expected_seq not in (None, prior[-1]["seq"]):
            raise HTTPException(409)
        return record(c, eid, body.case, prior, body.improved) | {"improved": body.improved}


@app.post("/episodes/{eid}/review")
def review(eid: str):
    with engine.begin() as c:
        owned(c, eid)
        h = history(c, eid)
        if not h or not h[-1]["sbar"]:
            raise HTTPException(409)
        r = t["doctor_reviews"]
        c.execute(
            r.update()
            .where(r.c.assessment_id == h[-1]["assessment_id"], r.c.status == "pending")
            .values(
                status="completed",
                doctor_id="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1",
                decision="agree_ai",
                final_care_level=h[-1]["level"],
                replied_at=func.now(),
            )
        )
        return {"decision": "demo_received"}


@app.post("/episodes/{eid}/shares")
def share(eid: str):
    with engine.begin() as c:
        owned(c, eid)
        token, key = secrets.token_urlsafe(32), uid()
        c.execute(
            shares.insert().values(
                id=key,
                user_id=USER,
                episode_id=eid,
                token_hash=digest(token),
                expires_at=datetime.fromtimestamp(time.time() + 86400, timezone.utc),
            )
        )
        return {"id": key, "path": "/share/" + token}


@app.delete("/shares/{key}", status_code=204)
def revoke(key: UUID):
    with engine.begin() as c:
        q = (shares.c.id == str(key)) & (shares.c.user_id == USER)
        owned(c, c.scalar(select(shares.c.episode_id).where(q)))
        c.execute(shares.update().where(q, shares.c.revoked_at.is_(None)).values(revoked_at=now()))


@app.get("/share/{token}")
def read(token: str, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with engine.begin() as c:
        s = c.execute(
            select(shares).where(shares.c.token_hash == digest(token)).with_for_update()
        ).first()
        if (
            not s
            or s.revoked_at
            or not c.scalar(select(t["episodes"].c.id).where(
                t["episodes"].c.id == s.episode_id,
                t["episodes"].c.user_id == s.user_id,
            ))
            or (
                s.expires_at
                if s.expires_at.tzinfo
                else s.expires_at.replace(tzinfo=timezone.utc)
            )
            <= now()
        ):
            raise HTTPException(410)
        c.execute(
            shares.update()
            .where(shares.c.id == s.id)
            .values(view_count=shares.c.view_count + 1, last_viewed_at=now())
        )
        return {"synthetic": True, "history": history(c, s.episode_id)}
