#!/usr/bin/env bash
# The only alarm file that changes per app: install what the app needs, then run its tests.
# It must end with an error when a test fails.
set -euo pipefail
npm ci
npm test
