import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from backend.app import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    url = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{tmp_path}/test.db"
    monkeypatch.setattr(main, "engine", create_engine(url))
    with TestClient(main.app) as c:
        yield c


@pytest.mark.parametrize(
    "case,level",
    [
        ("home", "self_care"),
        ("pharmacy", "pharmacist"),
        ("alert", "emergency"),
        ("handoff", "doctor"),
    ],
)
def test_routes(client, case, level):
    a = client.post("/triage/start", json={"case": case}).json()
    assert a["level"] == level
    with main.engine.connect() as c:
        assert set(
            c.scalars(
                select(main.symptoms.c.presence).where(
                    main.symptoms.c.session_id == a["session_id"]
                )
            )
        ) == {"absent", "unknown", "present"}


def test_followup(client):
    e = client.post("/triage/start", json={"case": "home"}).json()["episode_id"]
    assert client.post(f"/episodes/{e}/review").status_code == 409
    a = client.post(f"/triage/{e}/reassess", json={"case": "home"}).json()
    assert (
        a["seq"] == 2 and a["episode_id"] == e and a["level"] == "doctor" and a["sbar"]
    )
    assert client.post(f"/episodes/{e}/review").json()["decision"] == "demo_received"
    share = client.post(f"/episodes/{e}/shares").json()
    assert len(client.get(share["path"]).json()["history"]) == 2
    assert client.delete("/shares/" + share["id"]).status_code == 204
    assert client.get(share["path"]).status_code == 410


def test_override(client):
    e = client.post("/triage/start", json={"case": "home"}).json()["episode_id"]
    for case in ["alert", "home"]:
        assert (
            client.post(f"/triage/{e}/reassess", json={"case": case}).json()["level"]
            == "emergency"
        )


def test_isolation(client):
    assert client.get("/health").status_code == 200
    assert (
        client.post(
            "/triage/start", json={"case": "home", "patient": "test"}
        ).status_code
        == 422
    )
    assert client.post("/episodes/missing/shares").status_code == 404


def test_expiry(client, monkeypatch):
    e = client.post("/triage/start", json={"case": "home"}).json()["episode_id"]
    s = client.post(f"/episodes/{e}/shares").json()
    with main.engine.connect() as c:
        assert c.scalar(
            select(main.shares.c.token_hash).where(main.shares.c.id == s["id"])
        ) == main.digest(s["path"].split("/")[-1])
    now = main.time.time()
    monkeypatch.setattr(main.time, "time", lambda: now + 86401)
    assert client.get(s["path"]).status_code == 410


def test_catalog(client):
    assert client.get("/knowledge/summary").json() == dict(
        conditions=5, rules=5, groups=5, clinical_use=False
    )
    assert len(client.get("/providers").json()) == 3
    assert (
        "RF_CHEST_PAIN_CARDIAC"
        in client.post("/triage/start", json={"case": "alert"}).json()["red_flags"]
    )
    from ai.triage.catalog import fixture_flags

    assert not fixture_flags("demo")


def test_history_owned(client):
    initial = client.get("/episodes").json()
    with main.engine.begin() as c:
        c.execute(
            main.t["episodes"]
            .insert()
            .values(
                id=main.uid(),
                user_id="22222222-2222-2222-2222-222222222222",
                title="other",
                chief_complaint="demo",
            )
        )
    assert client.get("/episodes").json() == initial
    e = client.post("/triage/start", json={"case": "home"}).json()["episode_id"]
    client.post(f"/triage/{e}/reassess", json={"case": "home"})
    assert {
        "episode_id": e,
        "session_count": 2,
        "latest_level": "doctor",
    } in client.get("/episodes").json()


def test_tables(client):
    assert len(main.t) == 14
    e = client.post("/triage/start", json={"case": "home"}).json()["episode_id"]
    a = client.post(f"/triage/{e}/reassess", json={"case": "home"}).json()
    client.post(f"/episodes/{e}/review")
    with main.engine.connect() as c:
        for table, key, val in [
            ("care_actions", "assessment_id", a["assessment_id"]),
            ("follow_up_logs", "episode_id", e),
            ("messages", "session_id", a["session_id"]),
        ]:
            t = main.t[table]
            assert c.scalar(select(t.c.id).where(t.c[key] == val))
        r = main.t["doctor_reviews"]
        assert (
            c.scalar(select(r.c.status).where(r.c.assessment_id == a["assessment_id"]))
            == "completed"
        )


def test_improvement_snapshot_and_retry(client):
    first = client.post("/triage/start", json={"case": "home"}).json()
    eid = first["episode_id"]
    path = f"/triage/{eid}/reassess"
    a, p = main.t["assessments"], main.t["health_profiles"]
    with main.engine.begin() as c:
        c.execute(p.update().where(p.c.user_id == main.USER).values(allergies=["fixture"]))
    data = {"case": "home", "improved": True, "expected_seq": 1}
    second = client.post(path, json=data).json()
    assert second["session_id"] != first["session_id"] and second["level"] == "self_care"
    assert client.post(path, json=data).status_code == 409
    assert client.post(path, json=data | {"improved": "false"}).status_code == 422
    with main.engine.connect() as c:
        old, new = [c.scalar(select(a.c.health_profile_snapshot).where(
            a.c.id == item["assessment_id"])) for item in (first, second)]
        assert old["allergies"] != new["allergies"] == ["fixture"]
    share = client.post(f"/episodes/{eid}/shares").json()
    rows = client.get("/episodes?include_details=true").json()
    row = next(x for x in rows if x["episode_id"] == eid)
    assert [x["improved"] for x in row["history"]] == [None, True]
    assert set(row["shares"][0]) == {"id", "expires_at", "revoked_at"}
    assert row["shares"][0]["id"] == share["id"]
    for case in ("alert", "home"):
        assert client.post(path, json={"case": case, "improved": True}).json()["level"] == "emergency"


def test_cross_owner_and_repeat_review(client, monkeypatch):
    eid = client.post("/triage/start", json={"case": "handoff"}).json()["episode_id"]
    review = f"/episodes/{eid}/review"
    for _ in range(2):
        assert client.post(review).json()["decision"] == "demo_received"
    url = f"/episodes/{eid}/shares"
    key = client.post(url).json()["id"]
    monkeypatch.setattr(main, "USER", "22222222-2222-2222-2222-222222222222")
    assert client.post(review).status_code == client.post(url).status_code == 404
    assert client.delete("/shares/" + key).status_code == 404
    assert client.post(f"/triage/{eid}/reassess", json={"case": "home"}).status_code == 404


def test_rollback_after_writes(client, monkeypatch):
    eid = client.post("/triage/start", json={"case": "home"}).json()["episode_id"]
    original = main.finish

    def fail(*args):
        original(*args)
        raise RuntimeError("fixture rollback")

    monkeypatch.setattr(main, "finish", fail)
    with pytest.raises(RuntimeError, match="fixture rollback"):
        client.post(f"/triage/{eid}/reassess", json={"case": "home"})
    with main.engine.connect() as c:
        assert len(main.history(c, eid)) == 1
        logs = main.t["follow_up_logs"]
        assert not c.scalar(select(logs.c.id).where(logs.c.episode_id == eid))
