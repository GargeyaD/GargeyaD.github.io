#!/usr/bin/env bash
# Runs the browser end-to-end test against a throw-away copy of the project (your real content/ is never touched).
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d); R="$T/root"; mkdir -p "$R"
cp -r content "$R/content"
git init -q "$R"; git -C "$R" config user.email t@t; git -C "$R" config user.name t
git init -q --bare "$T/remote.git"; git -C "$R" remote add origin "$T/remote.git"
PORT=${PSE_TEST_PORT:-4411}
PSE_ROOT="$R" PSE_PORT=$PORT node server/index.js > "$T/server.log" 2>&1 &
SP=$!; trap 'kill $SP 2>/dev/null' EXIT
sleep 1.5
PSE_ROOT="$R" PSE_REMOTE="$T/remote.git" python3 test/e2e.py "http://localhost:$PORT" "${SHOTS:-/tmp/shots}" test/fixtures/test-image.png
