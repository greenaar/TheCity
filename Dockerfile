# TheCity server: Bun + TypeScript, single process (HTTP/WebSocket, client bundled
# at runtime from client/ via Bun.build — no separate frontend build).
# LLMs are external: set *_URL in docker-compose / .env to enable, leave empty to
# run rules-only. Persistence lives in /app/data (named volume in compose).
#
# Stages:  runtime (default, last) – what runs;  test – all checks, `docker build --target test .` (CI)
# Bun: the one place that sets the version for live, CI and tests; keep "packageManager" in package.json the same.
FROM oven/bun:1.4.5 AS base

WORKDIR /app

# Runtime deps only: three. Client is transpiled at runtime, so @types/playwright
# (devDependencies) are not needed in the image.
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

# Only what server/main.ts resolves at runtime: ROOT/client, ROOT/server, ROOT/shared.
# ai/ is host-only (model servers, ComfyUI); tools/ only goes into the test stage.
COPY server ./server
COPY client ./client
COPY shared ./shared

# A client that does not bundle must stop the build, not surprise the first visitor.
RUN bun run bundle && rm -rf node_modules/.cache

# ---- all checks: type check, client bundles, tools/*-check.ts
FROM base AS test
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY tools ./tools
COPY desktop ./desktop
ARG JOBS=
RUN JOBS=$JOBS bun run test

# ---- the image that runs
FROM base AS runtime

# Volume mount point; the server creates data/, data/reports/ itself on first start.
RUN mkdir -p /app/data

EXPOSE 8420

# Port from $PORT (default 8420), data dir fixed to the volume mount.
CMD ["bun", "run", "server/main.ts", "--data", "/app/data"]
