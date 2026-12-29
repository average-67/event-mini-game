# The Railway image: the game server and the built web app on one origin.
FROM node:24-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend ./
RUN npm run build

FROM python:3.14-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.13 /uv /bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_DEV=1 UV_FROZEN=1 UV_PYTHON_DOWNLOADS=never \
    PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1

# dependencies first: a source change rebuilds only the layers below
COPY pyproject.toml uv.lock .python-version ./
COPY backend/pyproject.toml backend/
RUN uv sync --package offmeta --no-install-workspace
COPY backend/src backend/src
RUN uv sync --package offmeta
COPY --from=web /web/dist frontend/dist
COPY deploy/start.sh deploy/

# Railway's edge overwrites X-Real-IP with the client's address: the rate limit counts by it
ENV OFFMETA_CLIENT_IP_HEADER=x-real-ip OFFMETA_DB=/data/offmeta.sqlite
EXPOSE 8300
CMD ["sh", "deploy/start.sh"]
