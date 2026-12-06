#!/usr/bin/env bash
# tests/run.sh -- the tests of the package: every `test` function of it, run
# by `scaly test` on the package root.
#
#   tests/run.sh [scaly-binary]   (default: SCALY, else the `scaly` on the PATH)
#
# Needs an installed Scaly (https://scaly.io). Exit status 0 when all passed.
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/.." || exit 2
SCALY="${1:-${SCALY:-$(command -v scaly 2>/dev/null)}}"
if [ -z "$SCALY" ]; then
  echo "no scaly on the PATH: install Scaly (https://scaly.io) or set SCALY" >&2
  exit 2
fi
version="$(ls packages/dazy | grep '^[0-9][0-9.]*$' | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)"
out="$("$SCALY" test "packages/dazy/$version/dazy.scaly" 2>&1)"
rc=$?
if [ "$rc" -eq 0 ] && echo "$out" | tail -1 | grep -q ' passed$'; then
  echo "dazy: PASS ($(echo "$out" | tail -1))"
  exit 0
fi
echo "dazy: FAIL (rc=$rc)"
echo "$out" | grep -v ' \.\.\. ok$' | tail -12
exit 1
