"""Write synthetic cases only to the local demo. Never print share URLs."""
import httpx


def smoke(client):
    assert client.get("/health").json() == {"mode": "synthetic"}

    def start(case):
        response = client.post("/triage/start", json={"case": case})
        assert response.status_code == 201
        return response.json()

    assert start("home")["level"] == "self_care"
    alert = start("alert")
    assert alert["level"] == "emergency" and alert["red_flags"]
    first = start("home")
    eid = first["episode_id"]
    body = {"case": "home", "expected_seq": 1}
    second = client.post(f"/triage/{eid}/reassess", json=body).json()
    assert second["level"] == "doctor" and second["sbar"]
    assert second["episode_id"] == eid and second["session_id"] != first["session_id"]
    assert second["seq"] == 2 and second["improved"] is False
    assert client.post(f"/triage/{eid}/reassess", json=body).status_code == 409
    assert client.post(f"/episodes/{eid}/review").json()["decision"] == "demo_received"
    share = client.post(f"/episodes/{eid}/shares").json()
    try:
        assert share["path"].startswith("/share/")
        assert len(client.get(share["path"]).json()["history"]) == 2
    finally:
        assert client.delete("/shares/" + share["id"]).status_code == 204
    assert client.get(share["path"]).status_code == 410
    print("OK: home, alert, 48h, SBAR, review, revoke")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O")
    with httpx.Client(base_url="http://127.0.0.1:8000", trust_env=False) as api:
        smoke(api)
