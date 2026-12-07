# Development image (D-138): Node + git + OpenSSL only. The code is NOT copied in: docker-compose.yml mounts
# the project folder, so the app hot-reloads your edits and Dev Studio works on your real git repository.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates git \
    && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /workspace
