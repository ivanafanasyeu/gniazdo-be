#!/usr/bin/env bash
# When Claude stops: if code changed, typecheck and run unit tests. Failures send Claude back to fix them.
input=$(cat)
# Already continuing because of this hook: don't loop.
[ "$(echo "$input" | jq -r '.stop_hook_active')" = "true" ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
# Only when TS code changed (tracked or new).
changed=$( { git diff --name-only HEAD; git ls-files --others --exclude-standard; } 2>/dev/null | grep -E '^(src|test)/.*\.ts$')
[ -z "$changed" ] && exit 0
if ! out=$(pnpm typecheck 2>&1); then
	echo "Typecheck failed:" >&2; echo "$out" | tail -40 >&2; exit 2
fi
if ! out=$(pnpm test 2>&1); then
	echo "Tests failed:" >&2; echo "$out" | tail -60 >&2; exit 2
fi
exit 0
