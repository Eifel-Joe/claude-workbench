#!/usr/bin/env bash
set -euo pipefail

# The login helper offered to take the code by hand or from a file and piped it
# into a new Claude. A code only works in the Claude that showed its link, so
# that never logged anyone in and left the code in the conversation (n55, found
# by owine, owine/claude-terminal-home-assistant#707).

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
# shellcheck source=tests/lib-cells.sh
source "$repo_root/tests/lib-cells.sh"
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (auth helper): $*" >&2
    exit 1
}

helper="$repo_root/claude-workbench/scripts/claude-auth-helper.sh"
bin="$tmp_dir/bin"
mkdir -p "$bin"
# Stub claude: one line per start, with the number of its arguments.
cat > "$bin/claude" << 'STUB_EOF'
#!/bin/sh
echo "started with $# arguments $*" >> "$CLAUDE_STUB_LOG"
STUB_EOF
printf '#!/bin/sh\n' > "$bin/clear"
chmod +x "$bin/claude" "$bin/clear"

export CLAUDE_AUTH_CODE_FILE="$tmp_dir/auth-code.txt"
export CLAUDE_STUB_LOG="$tmp_dir/claude.log"
out="$tmp_dir/out"

# run_helper INPUT - what was typed, as printf understands it.
run_helper() {
    rm -f "$CLAUDE_STUB_LOG"
    # shellcheck disable=SC2059  # the input is the format on purpose
    printf "$1" | PATH="$bin:$PATH" timeout 30 bash "$helper" > "$out" 2>&1
}

run_helper '2\n' || fail "Back did not end with status 0: $(cat "$out")"
[ ! -e "$CLAUDE_STUB_LOG" ] || fail "Back started claude"
grep -q '1) 🔄 Start Claude and log in' "$out" || fail "the login is not offered: $(cat "$out")"
grep -q '2) ❌ Back to the menu' "$out" || fail "the way back is not offered"
if grep -qE '3\)|[Mm]anual input|Read code|Code:' "$out"; then
    fail "a way that cannot log anyone in is still offered: $(cat "$out")"
fi
# The menu points to where the link can be opened from.
grep -q 'Copy link' "$out" || fail "no hint at the Copy link button"
grep -q 'notification' "$out" || fail "no hint at the notification"
if grep -q 'rm ' "$out"; then fail "a code file is mentioned although there is none"; fi
[ "$(widest < "$out")" -le 45 ] || fail "wider than a phone's 45 columns: $(widest < "$out")"

run_helper '1\nsecret-code\n' || fail "the login did not end with status 0: $(cat "$out")"
[ "$(cat "$CLAUDE_STUB_LOG")" = "started with 0 arguments " ] || \
    fail "claude must start once, without arguments: $(cat "$CLAUDE_STUB_LOG")"

# The old numbers do nothing.
run_helper '3\n2\n' || fail "an unknown choice ended the helper"
grep -q 'Invalid choice' "$out" || fail "3 was not refused"
run_helper '4\n2\n' || fail "an unknown choice ended the helper"
grep -q 'Invalid choice' "$out" || fail "4 was not refused"
[ ! -e "$CLAUDE_STUB_LOG" ] || fail "an unknown choice started claude"

# End of input: nothing left to choose, no endless loop.
status=0
run_helper '' || status=$?
[ "$status" -ne 124 ] || fail "the helper loops when its input ends"

# A code file from before: named with the way to delete it, never read, never
# removed on its own.
printf 'secret-code\n' > "$CLAUDE_AUTH_CODE_FILE"
run_helper '2\n' || fail "the helper failed with an old code file"
grep -qF "rm $CLAUDE_AUTH_CODE_FILE" "$out" || fail "the old code file is not mentioned: $(cat "$out")"
if grep -q 'secret-code' "$out"; then fail "the code was shown"; fi
[ "$(cat "$CLAUDE_AUTH_CODE_FILE")" = secret-code ] || fail "the code file was changed"
# The path here is the test's own, so measure with the real one.
[ "$(sed "s|$tmp_dir|/config|g" "$out" | widest)" -le 45 ] || fail "the hint is wider than 45 columns"

echo "Auth helper suite passed"
