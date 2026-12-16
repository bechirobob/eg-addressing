#!/bin/sh
# Builds the console's Next standalone output inside the Node runtime image (as the deploy user, so
# the files stay ours), then swaps it into app/ whole. The console container mounts
# app/.next/standalone read only; restart it afterwards.
set -eu
cd "$(dirname "$0")"
docker run --rm --user "$(id -u):$(id -g)" -e HOME=/tmp -e NEXT_TELEMETRY_DISABLED=1 \
  -v "$PWD/app-src:/src" -w /src eg-census-web:latest \
  sh -c 'if [ ! -d node_modules/next ]; then npm ci --include=dev --no-audit --no-fund; fi && npm run build'
out=app.new
rm -rf "$out"
mkdir -p "$out/.next"
cp -R app-src/.next/standalone "$out/.next/standalone"
cp -R app-src/.next/static "$out/.next/standalone/.next/static"
cp -R app-src/public "$out/.next/standalone/public"
# Mount point for the tmpfs the console writes its cache to.
mkdir -p "$out/.next/standalone/.next/cache"
rm -rf app.old
if [ -d app ]; then mv app app.old; fi
mv "$out" app
rm -rf app.old
echo "console build ready"
