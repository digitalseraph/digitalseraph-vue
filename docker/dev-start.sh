#!/bin/sh
# compose.yaml runs this: packages, database, then the dev server with live reload.
set -eu
CI=true pnpm install --frozen-lockfile --prefer-offline # CI: never ask a question
pnpm db:migrate:local
posts=$(pnpm --silent exec wrangler d1 execute DB --local --json --command "SELECT count(*) AS n FROM writing" | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8"))[0].results[0].n')
if [ "$posts" = 0 ]; then
  echo "Loading the sample content"
  pnpm --silent exec wrangler d1 execute DB --local --file tests/e2e/fixtures/seed.sql > /dev/null
fi
exec pnpm exec nuxt dev --host 0.0.0.0 --port 3000
