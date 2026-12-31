#!/bin/sh
# compose.yaml runs this: packages, database, then the dev server with live reload.
set -eu
CI=true pnpm install --frozen-lockfile --prefer-offline # CI: never ask a question
pnpm db:migrate:local
# Only ever once: the sample content would overwrite pages that were edited since
if [ ! -f .wrangler/seeded ]; then
  echo "Loading the sample content"
  pnpm --silent exec wrangler d1 execute DB --local --file tests/e2e/fixtures/seed.sql > /dev/null
  touch .wrangler/seeded
fi
exec pnpm exec nuxt dev --host 0.0.0.0 --port 3000
