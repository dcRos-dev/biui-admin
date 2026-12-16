#!/usr/bin/env bash
# One command: checks, build for staging, copy to the VPS.
#
#   VPS_HOST=<ip or name> VPS_USER=deploy npm run publish:staging
#
# Needs an SSH key that already opens the VPS (the same one used by the
# backend deploy). Nothing secret is read or written here.
set -euo pipefail

: "${VPS_HOST:?Set VPS_HOST (address of the VPS)}"
: "${VPS_USER:?Set VPS_USER (the deploy user)}"
DEST="/var/www/biui-admin-staging"
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=15)

cd "$(dirname "$0")/.."

echo "==> Checks"
npm run typecheck
npm run lint
npm test

echo "==> Build (staging)"
npm run build:staging

# Never publish a build that points anywhere but staging.
if ! grep -rq "staging-api.dcros.tech" dist/assets; then
  echo "dist/ does not point to staging-api.dcros.tech: not publishing." >&2
  exit 1
fi
if grep -rq "localhost:3000" dist/assets; then
  echo "dist/ still points to a local API: not publishing." >&2
  exit 1
fi

echo "==> Copy to ${VPS_USER}@${VPS_HOST}:${DEST}"
INCOMING="biui-admin-incoming"
tar -czf - -C dist . | ssh "${SSH_OPTS[@]}" "${VPS_USER}@${VPS_HOST}" "
  set -euo pipefail
  test -d '${DEST}'
  rm -rf ~/${INCOMING} && mkdir ~/${INCOMING}
  tar -xzf - -C ~/${INCOMING}
  test -f ~/${INCOMING}/index.html
  find '${DEST}' -mindepth 1 -delete
  cp -a ~/${INCOMING}/. '${DEST}'/
  rm -rf ~/${INCOMING}
"

echo "==> Check"
code="$(curl -s -o /dev/null -w '%{http_code}' https://admin-staging.dcros.tech/ || true)"
echo "https://admin-staging.dcros.tech/ answers ${code}"
[ "${code}" = "200" ]
echo "Done."
