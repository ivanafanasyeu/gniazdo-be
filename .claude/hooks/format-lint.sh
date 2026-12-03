#!/usr/bin/env bash
# After each edit: format the file, then lint it. Lint errors go back to Claude (exit 2).
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
	*.ts|*.js|*.mts|*.cts) ;;
	*) exit 0 ;;
esac
cd "$CLAUDE_PROJECT_DIR" || exit 0
pnpm exec oxfmt "$file" >/dev/null 2>&1
if ! out=$(pnpm exec oxlint "$file" 2>&1); then
	echo "oxlint failed for $file:" >&2
	echo "$out" >&2
	exit 2
fi
exit 0
