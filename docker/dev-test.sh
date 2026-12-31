#!/bin/sh
# compose.yaml runs this for `test` and `e2e`: the checks of .woodpecker/ci.yaml,
# without Lighthouse. It works on a copy, so nothing in the checkout or in the
# running site's data changes. Changes that are not committed yet are tested too.
set -eu
mode=$1
shift
cd /app
mkdir /tmp/work
if git rev-parse HEAD >/dev/null 2>/dev/null; then # without the ignored files, such as local secrets
  git ls-files -z --cached --others --exclude-standard | tar -c --null -T - --ignore-failed-read | tar -x -C /tmp/work
else # a git worktree: its history is outside the mounted folder
  tar -c --exclude=./.git --exclude=./node_modules --exclude=./.nuxt --exclude=./.output --exclude=./.wrangler --exclude='./.dev.vars*' --exclude='./.env' . | tar -x -C /tmp/work
fi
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
if [ "$mode" = test ]; then exec pnpm exec vitest run tests/unit/buildOutput.test.ts tests/unit/noSecretsInBuild.test.ts; fi

# All browsers share one server: with more, pages get too slow for the tests' time limits
workers=$(($(nproc) / 2))
[ "$workers" -le 6 ] || workers=6
[ "$workers" -ge 1 ] || workers=1
exec pnpm test:e2e --workers="$workers" --reporter=list "$@"
