# The API as one image: the code, the database migrations and the starting book.
# Built and run by the docker-compose.yml in the folder above.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Dependencies first: this layer is rebuilt only when the requirements change, not on every code change.
COPY requirements.txt constraints.txt ./
RUN pip install --no-cache-dir -r requirements.txt -c constraints.txt

COPY alembic.ini ./
COPY migrations ./migrations
COPY bench_service ./bench_service
COPY data/benchmark.csv ./data/benchmark.csv

# The API needs no rights on the machine, so it does not run as root.
RUN useradd --uid 10001 --no-create-home app
USER app

EXPOSE 5000

# On every start: bring the tables up to date, load the starting book if the benchmark is empty
# (the seed does nothing when it already has rows), then serve.
# Migrating on start is right for one copy of the API. With several copies it would become a
# separate step that runs once before any of them starts.
CMD ["sh", "-c", "alembic upgrade head && python -m bench_service.seed && exec uvicorn bench_service.main:app --host 0.0.0.0 --port 5000 --proxy-headers --forwarded-allow-ips='*'"]
