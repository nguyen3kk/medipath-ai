from pathlib import Path
import json
from backend.app.main import app

assert json.loads(Path("docs/openapi.json").read_text()) == app.openapi()
print(len(app.openapi()["paths"]), "paths")
