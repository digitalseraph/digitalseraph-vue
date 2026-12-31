# The images behind compose.yaml, for local development and tests. They hold
# nothing but tools: code and scripts are mounted, so a git pull needs no rebuild.
FROM docker.io/library/node:24.18.0-bookworm-slim AS dev
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git
RUN npm install --global --silent pnpm@10.33.0
ENV HOME=/tmp/home NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false npm_config_store_dir=/pnpm-store npm_config_update_notifier=false
WORKDIR /app

# The browser tests. The version must be the one of @playwright/test in package.json.
FROM mcr.microsoft.com/playwright:v1.64.1-noble AS e2e
COPY --from=dev /usr/local/bin/node /usr/local/bin/node
RUN npm install --global --silent pnpm@10.33.0
ENV HOME=/tmp/home NUXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false npm_config_store_dir=/pnpm-store npm_config_update_notifier=false
WORKDIR /app
