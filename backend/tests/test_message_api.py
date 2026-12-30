"""Run with P1's ai/ available on PYTHONPATH before the branches are combined."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select

from backend.app import main

from backend.app.api import conversation


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "engine", create_engine(f"sqlite:///{tmp_path}/preview.db"))
    with TestClient(main.app) as c:
        yield c


@pytest.mark.parametrize("case,level", [
    ("home", "self_care"), ("pharmacy", "pharmacist"), ("alert", "emergency")
])
def test_final(client, case, level):
    response = client.post("/triage/message", json={"case": case})
    data = response.json()
    if conversation.run_triage_turn is None and case != "alert":
        assert response.status_code == 503 and data["stage"] == "unavailable"
        return
    assert data["level"] == level and data["assessment_id"]
    assert bool(data["red_flags"]) == (case == "alert")


def test_continue(client):
    def post(**fields):
        return client.post("/triage/message", json={"case": "handoff", **fields})

    assert post(user_id=main.USER).status_code == 422
    assert post(session_id=main.uid(), answer="unknown").status_code == 404
    first = post().json()
    if conversation.run_triage_turn is None:
        assert first["stage"] == "unavailable"
        return
    assert first["stage"] == "questioning" and not first["assessment_id"]
    sid = first["session_id"]
    assert post(case="home", session_id=sid, answer="absent").status_code == 409
    second = post(session_id=sid, answer="absent").json()
    assert second["episode_id"] == first["episode_id"]
    assert second["session_id"] == sid and second["level"] == "doctor"
    assert post(session_id=sid, answer="unknown").status_code == 409
    with main.engine.connect() as c:
        assert len(main.history(c, first["episode_id"])) == 1
        assert "absent" in c.scalars(select(main.symptoms.c.presence)).all()


def test_failure(client, monkeypatch):
    def timeout(*args, **kwargs):
        raise TimeoutError

    monkeypatch.setattr(conversation, "run_triage_turn", timeout)
    r = client.post("/triage/message", json={"case": "home"})
    assert r.status_code == 503 and r.json()["level"] is None
    with main.engine.connect() as c:
        assert not c.scalar(select(main.t["episodes"].c.id))


def test_adapter_error_cannot_suppress_alert(client, monkeypatch):
    monkeypatch.setattr(conversation, "run_triage_turn", lambda *a, **kw: (None, None))
    assert client.post("/triage/message", json={"case": "home"}).status_code == 503
    data = client.post("/triage/message", json={"case": "alert"}).json()
    assert data["level"] == "emergency" and data["red_flags"]
