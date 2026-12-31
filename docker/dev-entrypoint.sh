#!/bin/sh
# Runs the command as the owner of the mounted checkout, so files it writes there
# belong to you. In rootless Podman your user is root inside the container: stay root.
set -eu
owner=$(stat -c %u:%g /app)
mkdir -p "$HOME"
# New volumes belong to root. So do the empty folders that Docker adds to the
# checkout to mount them on, which only show through /checkout.
for dir in "$HOME" /pnpm-store /app/node_modules /app/.nuxt /app/.wrangler /checkout/node_modules /checkout/.nuxt /checkout/.wrangler; do
  if [ -d "$dir" ] && [ "$(stat -c %u:%g "$dir")" = 0:0 ]; then chown "$owner" "$dir" 2>/dev/null || true; fi
done
[ "$owner" = 0:0 ] || set -- setpriv --reuid "${owner%:*}" --regid "${owner#*:}" --clear-groups "$@"
exec "$@"
