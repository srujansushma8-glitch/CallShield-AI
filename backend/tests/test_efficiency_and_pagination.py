from fastapi.testclient import TestClient
from sqlalchemy import event

from tests.conftest import TEST_ENGINE, csrf_headers, register_user


def test_scan_and_incident_pagination(client: TestClient):
    auth = register_user(client, "pager@example.com", "Pager User")
    hdrs = csrf_headers(auth)

    for idx in range(5):
        resp = client.post(
            "/api/scans",
            json={
                "communication_type": "sms",
                "input_text": f"Urgent wire transfer #{idx} right now, do not tell anyone!",
            },
            headers=hdrs,
        )
        assert resp.status_code == 201

        inc_resp = client.post(
            "/api/incidents",
            json={
                "title": f"Incident #{idx}",
                "description": f"Suspicious SMS incident #{idx}",
                "channel": "sms",
                "severity": "high" if idx % 2 == 0 else "critical",
            },
            headers=hdrs,
        )
        assert inc_resp.status_code == 201

    p1 = client.get("/api/scans?page=1&page_size=2").json()
    p2 = client.get("/api/scans?page=2&page_size=2").json()
    p3 = client.get("/api/scans?page=3&page_size=2").json()
    assert p1["total"] == 5
    assert len(p1["items"]) == 2
    assert len(p2["items"]) == 2
    assert len(p3["items"]) == 1
    seen_ids = {item["id"] for item in p1["items"] + p2["items"] + p3["items"]}
    assert len(seen_ids) == 5

    inc_p1 = client.get("/api/incidents?page=1&page_size=3").json()
    inc_p2 = client.get("/api/incidents?page=2&page_size=3").json()
    assert inc_p1["total"] == 5
    assert len(inc_p1["items"]) == 3
    assert len(inc_p2["items"]) == 2


def test_list_families_bounded_queries_no_n_plus_one(client: TestClient):
    auth = register_user(client, "multifam@example.com", "Multi Family")
    hdrs = csrf_headers(auth)

    for idx in range(8):
        fam = client.post("/api/families", json={"name": f"Family {idx}"}, headers=hdrs).json()
        if idx % 2 == 0:
            client.post(
                f"/api/families/{fam['id']}/safe-word",
                json={"safe_phrase": f"cedar bridge {idx}"},
                headers=hdrs,
            )
        client.post(
            f"/api/families/{fam['id']}/contacts",
            json={
                "name": f"Contact {idx}",
                "relationship_label": "Sibling",
                "phone_number": f"+1-555-010{idx}",
            },
            headers=hdrs,
        )

    sql_statements = []

    def count_queries(_conn, _cursor, statement, _parameters, _context, _executemany):
        sql_statements.append(statement)

    event.listen(TEST_ENGINE, "before_cursor_execute", count_queries)
    try:
        resp = client.get("/api/families")
    finally:
        event.remove(TEST_ENGINE, "before_cursor_execute", count_queries)

    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 8
    # Expect bounded query count (session lookup + user lookup + family list + 3 grouped queries = ~6, not 1 + 3*8 = 25+)
    assert len(sql_statements) <= 8
    assert sum(1 for f in data if f["has_active_safe_word"]) == 4
    assert all(f["trusted_contact_count"] == 1 for f in data)


def test_analytics_sql_aggregation_accuracy(client: TestClient):
    auth = register_user(client, "metrics@example.com", "Metrics User")
    hdrs = csrf_headers(auth)
    fam = client.post("/api/families", json={"name": "Metrics Family"}, headers=hdrs).json()
    fid = fam["id"]

    # Create 1 benign scan (low) and 2 high/critical scans
    client.post(
        "/api/scans",
        json={
            "communication_type": "sms",
            "family_id": fid,
            "input_text": "See you at lunch at 1pm tomorrow.",
        },
        headers=hdrs,
    )
    for text in (
        "This is the IRS. Wire $2000 immediately or arrest warrant issued.",
        "Grandma car accident! Send gift card now and don't tell Mom or Dad.",
    ):
        client.post(
            "/api/scans",
            json={"communication_type": "call_transcript", "family_id": fid, "input_text": text},
            headers=hdrs,
        )

    ov = client.get(f"/api/analytics/overview?family_id={fid}").json()
    assert ov["total_scans"] == 3
    assert ov["high_risk_scans"] == 2
    dist_map = {item["category"]: item["count"] for item in ov["risk_distribution"]}
    assert dist_map["low_indicators"] == 1
    assert sum(dist_map.values()) == 3
    assert len(ov["signal_frequency"]) >= 3
