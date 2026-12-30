"""PostgreSQL is authoritative. SQLite approximates the demo DDL for offline tests."""

import re
from pathlib import Path
from sqlalchemy import MetaData, Uuid, event

ROOT = Path(__file__).resolve().parents[3]


def bootstrap(engine):
    sql, seed = [
        (ROOT / "db" / file).read_text(encoding="utf8")
        for file in ["schema.sql", "seed.sql"]
    ]
    if engine.dialect.name == "sqlite":

        @event.listens_for(engine, "connect")
        def fk(db, _):
            db.execute("PRAGMA foreign_keys=ON")

        enums = re.findall(r"CREATE TYPE (\w+) AS ENUM", sql)
        sql = sql[sql.index("CREATE TABLE") :]
        sql = re.sub(r"(?m)^(\s+\w+\s+)(" + "|".join(enums) + r")\b", r"\1TEXT", sql)
        sql = (
            sql.replace(" DEFAULT gen_random_uuid()", "")
            .replace("UUID", "TEXT")
            .replace("TIMESTAMPTZ", "TIMESTAMP")
            .replace("JSONB", "JSON")
            .replace("DEFAULT now()", "DEFAULT CURRENT_TIMESTAMP")
        )
        with engine.begin() as c:
            c.connection.driver_connection.executescript(
                ("BEGIN;\n" + sql + seed + "\nCOMMIT;")
                .replace("::jsonb", "")
                .replace("now()", "CURRENT_TIMESTAMP")
            )
    else:
        with engine.begin() as c:
            for script in (sql, seed):
                c.exec_driver_sql(script)
    m = MetaData()
    m.reflect(bind=engine, only=re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)", sql))
    for t in m.tables.values():
        for col in t.columns:
            if isinstance(col.type, Uuid):
                col.type.as_uuid = False
    return m.tables
