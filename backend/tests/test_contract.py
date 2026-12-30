import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, func, select
from sqlalchemy.exc import IntegrityError

from backend.app import main
from backend.app.schemas.conversation import Message


def test_clean_boot_and_restart(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path}/boot.db")
    for _ in range(2):
        tables = main.bootstrap(engine)
        assert len(tables) == 14
        with engine.connect() as c:
            for name, count in dict(users=2, health_profiles=2, providers=3,
                                    protocols=1, doctors=2).items():
                assert c.scalar(select(func.count()).select_from(tables[name])) == count
            assert not c.exec_driver_sql("PRAGMA foreign_key_check").all()
            with pytest.raises(IntegrityError):
                c.execute(tables["health_profiles"].insert().values(user_id=main.uid()))
        engine.dispose()


def test_fixture_input():
    assert Message(case="home", session_id=main.uid(), answer="unknown").answer == "unknown"
    with pytest.raises(ValidationError):
        Message(case="home", answer="unknown")
    with pytest.raises(ValidationError):
        Message(case="home", user_id=main.USER)
