FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir uv
COPY backend/pyproject.toml backend/uv.lock backend/
RUN uv sync --project backend --frozen
COPY backend/app backend/app
COPY ai ai
COPY data data
CMD ["backend/.venv/bin/python","-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8000","--no-access-log"]
COPY db db
