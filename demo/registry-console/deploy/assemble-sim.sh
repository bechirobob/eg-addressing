#!/bin/sh
# Builds the simulator's runtime folder from the synced source: its TypeScript, the location code
# engine it shares with the console, and the pg driver with its dependencies. Node runs the
# TypeScript directly, so there is no build step. Swaps the folder in whole; restart the sim after.
set -eu
cd "$(dirname "$0")"
src=app-src
out=sim-runtime.new
rm -rf "$out"
mkdir -p "$out/src/lib" "$out/node_modules"
cp "$src/package.json" "$out/"
cp -R "$src/sim" "$out/"
cp "$src/src/lib/location-code.ts" "$out/src/lib/"
for p in pg pg-connection-string pg-pool pg-protocol pg-types pg-int8 postgres-array postgres-bytea postgres-date postgres-interval xtend pgpass split2; do
  cp -R "$src/node_modules/$p" "$out/node_modules/"
done
rm -rf sim-runtime.old
if [ -d sim-runtime ]; then mv sim-runtime sim-runtime.old; fi
mv "$out" sim-runtime
rm -rf sim-runtime.old
echo "sim-runtime ready"
