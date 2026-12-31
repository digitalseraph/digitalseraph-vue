#!/bin/sh
# compose.yaml runs this for `test` and `e2e`: the checks of .woodpecker/ci.yaml,
# without the Lighthouse audit. It works on a copy, so nothing in the checkout or in the
# running site's data changes. Changes that are not committed yet are tested too.
set -eu
mode=$1
shift
mkdir /tmp/work
# Without the ignored files, such as local secrets. An empty repository of its own
# reads .gitignore, because in a git worktree the real one is outside the mounted folder.
git init --quiet /tmp/list
(cd /app && git --git-dir=/tmp/list/.git --work-tree=/app ls-files -z --others --exclude-standard | tar -c --null -T - --ignore-failed-read) | tar -x -C /tmp/work
cd /tmp/work
export CI=true
set -x
pnpm install --frozen-lockfile --prefer-offline

if [ "$mode" = test ] && [ $# -gt 0 ]; then exec pnpm exec vitest run "$@"; fi
if [ "$mode" = test ]; then
  pnpm test:coverage
  pnpm typecheck
  pnpm lint
fi
WORKERS_CI=1 pnpm build # as Cloudflare builds it
if [ "$mode" = test ]; then
  pnpm exec vitest run tests/unit/buildOutput.test.ts tests/unit/noSecretsInBuild.test.ts
  # The JavaScript the home page loads, against its limit
  pnpm e2e:serve > /tmp/server.log 2> /tmp/server.err &
  node docker/save-page.mjs http://localhost:3000/ index.html || { cat /tmp/server.log /tmp/server.err >&2; exit 1; }
  exec node scripts/check-route-budget.mjs index.html 122880 .output/public
fi

# All browsers share one server: with more, pages get too slow for the tests' time limits
workers=$(($(nproc) / 2))
[ "$workers" -le 6 ] || workers=6
[ "$workers" -ge 1 ] || workers=1
exec pnpm test:e2e --workers="$workers" --reporter=list "$@"
