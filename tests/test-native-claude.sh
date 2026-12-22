#!/usr/bin/env bash
# An old `claude update` left a link in /data/home/.local/bin, which comes
# before /usr/local/bin in the terminal, so `claude` typed there kept starting
# that old version after every app update (ESJavadex/claude-code-ha@32fdd07d).
# relink_stale_native_claude points an older or broken one at the app's Claude,
# leaves a newer one alone and never ends or blocks the start.
set -euo pipefail
# Like bashio 0.19.0, which run.sh runs under.
shopt -s inherit_errexit
# Git Bash copies instead of linking unless told otherwise; ignored elsewhere.
export MSYS=winsymlinks:sys

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
tmp_dir=$(cd "$(mktemp -d)" && pwd)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (native Claude): $*" >&2
    exit 1
}

log="$tmp_dir/log"
bashio::log.info() { printf 'info|%s\n' "$*" >> "$log"; }
bashio::log.warning() { printf 'warning|%s\n' "$*" >> "$log"; }
bashio::log.error() { printf 'error|%s\n' "$*" >> "$log"; }

printf 'flags\t\t: fpu sse4_2 popcnt\n' > "$tmp_dir/cpu-ok"
printf 'flags\t\t: fpu sse2\n' > "$tmp_dir/cpu-old"
export CPU_CHECK_SCRIPT="$repo_root/claude-workbench/scripts/cpu-check.sh"
export CPU_CHECK_ARCH=x86_64 CPU_CHECK_CPUINFO="$tmp_dir/cpu-ok"

# shellcheck disable=SC2034  # read by the sourced run.sh
OPTION_READ_GAVE_UP="$tmp_dir/options-unanswered"
# shellcheck disable=SC2034  # read by the sourced run.sh
CLAUDE_RUN_SH_SKIP_MAIN=true
# shellcheck source=/dev/null
source "$repo_root/claude-workbench/run.sh"
command -v relink_stale_native_claude > /dev/null || fail "run.sh has no relink_stale_native_claude"

versions="$tmp_dir/versions"
runs="$tmp_dir/runs"
export CLAUDE_BIN_LINK="$tmp_dir/usr/claude"
export CLAUDE_NATIVE_BIN_LINK="$tmp_dir/home/claude"
export PERSISTENT_CLAUDE_ROOT="$tmp_dir/npm"
export CLAUDE_VERSION_TIMEOUT=1
mkdir -p "$versions" "$tmp_dir/usr" "$tmp_dir/home" "$PERSISTENT_CLAUDE_ROOT/bin"

# fake_claude FILE BODY - a program that records that it ran.
fake_claude() {
    printf '#!/usr/bin/env bash\necho "%s" >> "%s"\n%s\n' "$1" "$runs" "$2" > "$1"
    chmod +x "$1"
}
release() { fake_claude "$versions/$1" "echo '$1 (Claude Code)'"; }

# run_case TARGET - link the native claude to TARGET and run the function.
# Called without ||, which would switch errexit off inside it: main() calls it
# the same way, so a failing command in it must end this test.
trap 'echo "FAIL (native Claude): a command failed in line $LINENO" >&2' ERR
run_case() {
    rm -f "$CLAUDE_NATIVE_BIN_LINK"
    ln -s "$1" "$CLAUDE_NATIVE_BIN_LINK"
    : > "$log"
    : > "$runs"
    relink_stale_native_claude
}
expect_replaced() {
    [ "$(readlink "$CLAUDE_NATIVE_BIN_LINK")" = "$CLAUDE_BIN_LINK" ] || \
        fail "$1: the link was not replaced: $(readlink "$CLAUDE_NATIVE_BIN_LINK"); $(cat "$log")"
}
expect_unchanged() {
    [ "$(readlink "$CLAUDE_NATIVE_BIN_LINK")" = "$2" ] || \
        fail "$1: the link changed to $(readlink "$CLAUDE_NATIVE_BIN_LINK")"
}
expect_no_run() {
    [ ! -s "$runs" ] || fail "$1: started $(tr '\n' ' ' < "$runs")"
}

release 2.1.316
ln -s "$versions/2.1.316" "$CLAUDE_BIN_LINK"

# 1. Older: replaced. 2.1.38 is older than 2.1.316, although it sorts after it
#    as text. The file stays, the log says where.
release 2.1.38
run_case "$versions/2.1.38"
expect_replaced "older"
[ -f "$versions/2.1.38" ] || fail "the old version was deleted"
grep -q "2\.1\.38.*2\.1\.316" "$log" || fail "the log does not name both versions: $(cat "$log")"
grep -qF "$versions/2.1.38" "$log" || fail "the log does not name the old file: $(cat "$log")"

# 2. Newer (from `claude update`) or equal: kept.
release 2.1.400
run_case "$versions/2.1.400"
expect_unchanged "newer" "$versions/2.1.400"
fake_claude "$versions/same" "echo '2.1.316 (Claude Code)'"
run_case "$versions/same"
expect_unchanged "equal" "$versions/same"

# 3. Broken: replaced.
fake_claude "$versions/exits-1" "echo '2.1.999 (Claude Code)'; exit 1"
run_case "$versions/exits-1"
expect_replaced "exit status 1"
fake_claude "$versions/no-version" "echo hello"
run_case "$versions/no-version"
expect_replaced "no version in the output"
run_case "$versions/gone"
expect_replaced "dead link"
# After a restore: /data/npm is not in the backup, the link to it is.
run_case "$PERSISTENT_CLAUDE_ROOT/bin/claude"
expect_replaced "dead link to the persistent Claude"
printf 'not a program\n' > "$versions/not-executable"
run_case "$versions/not-executable"
expect_replaced "not executable"

# 4. Hanging: cut off and replaced. BusyBox timeout (Alpine) ends only the
#    program itself; a child that lives on must not hold the start either.
mkdir "$tmp_dir/busybox"
cat > "$tmp_dir/busybox/timeout" << 'EOF'
#!/usr/bin/env bash
[ "$1" = -k ] && shift 2
seconds="$1"; shift
"$@" & pid=$!
for ((i = 0; i < seconds * 10; i++)); do
    kill -0 "$pid" 2>/dev/null || { wait "$pid"; exit; }
    sleep 0.1
done
kill "$pid"; exit 143
EOF
chmod +x "$tmp_dir/busybox/timeout"
fake_claude "$versions/hangs" "sleep 30"
for path in "$PATH" "$tmp_dir/busybox:$PATH"; do
    started=$SECONDS
    PATH="$path" run_case "$versions/hangs"
    [ $((SECONDS - started)) -lt 10 ] || fail "a hanging claude held the start for $((SECONDS - started)) s"
    expect_replaced "hanging"
done
# One that ignores the signal to end is killed.
fake_claude "$versions/stubborn" "trap '' TERM; sleep 25"
started=$SECONDS
run_case "$versions/stubborn"
[ $((SECONDS - started)) -lt 12 ] || fail "a claude that ignores TERM held the start for $((SECONDS - started)) s"
expect_replaced "ignores TERM"

# 5. A link left by the persistent Claude after that option was switched off:
#    replaced without starting it.
fake_claude "$PERSISTENT_CLAUDE_ROOT/bin/claude" "echo '2.1.999 (Claude Code)'"
run_case "$PERSISTENT_CLAUDE_ROOT/bin/claude"
expect_replaced "persistent Claude switched off"
expect_no_run "persistent Claude switched off"

# 6. The normal case costs nothing: both links lead to the same file.
run_case "$versions/2.1.316"
expect_unchanged "same file" "$versions/2.1.316"
expect_no_run "same file"
run_case "$CLAUDE_BIN_LINK"
expect_unchanged "link to the app's claude" "$CLAUDE_BIN_LINK"
expect_no_run "link to the app's claude"

# 7. Without x86-64-v2 every claude hangs: none is started, nothing changes.
CPU_CHECK_CPUINFO="$tmp_dir/cpu-old" run_case "$versions/2.1.38"
expect_unchanged "old CPU" "$versions/2.1.38"
expect_no_run "old CPU"

# 8. The app's own Claude does not answer: there is nothing to compare with.
rm -f "$CLAUDE_BIN_LINK"
ln -s "$versions/exits-1" "$CLAUDE_BIN_LINK"
run_case "$versions/2.1.38"
expect_unchanged "no reference version" "$versions/2.1.38"
rm -f "$CLAUDE_BIN_LINK"
run_case "$versions/2.1.38"
expect_unchanged "no reference at all" "$versions/2.1.38"
ln -s "$versions/2.1.316" "$CLAUDE_BIN_LINK"

# 9. A real file instead of a link was put there on purpose; nothing at all is
#    fine too.
rm -f "$CLAUDE_NATIVE_BIN_LINK"
echo own > "$CLAUDE_NATIVE_BIN_LINK"
relink_stale_native_claude
[ "$(cat "$CLAUDE_NATIVE_BIN_LINK")" = own ] || fail "a regular file was replaced"
rm -f "$CLAUDE_NATIVE_BIN_LINK"
relink_stale_native_claude
[ ! -e "$CLAUDE_NATIVE_BIN_LINK" ] || fail "a link was created where there was none"

# 10. The link cannot be written: a warning, the start goes on.
rm -f "$CLAUDE_NATIVE_BIN_LINK"
ln -s "$versions/2.1.38" "$CLAUDE_NATIVE_BIN_LINK"
mkdir -p "$tmp_dir/broken-ln"
printf '#!/bin/sh\nexit 1\n' > "$tmp_dir/broken-ln/ln"
chmod +x "$tmp_dir/broken-ln/ln"
: > "$log"
PATH="$tmp_dir/broken-ln:$PATH" relink_stale_native_claude
grep -q '^warning|' "$log" || fail "no warning for a link that cannot be written: $(cat "$log")"

echo "Native Claude suite passed"
