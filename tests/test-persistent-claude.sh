#!/usr/bin/env bash
# /data/npm (the persistent Claude Code) is left out of Home Assistant backups
# (backup_exclude, tests/test-backup-exclude.sh), so after a restore it is gone.
# setup_persistent_claude installs it again, also with the automatic update
# switched off, and without a network the Claude from the image stays in use.
set -euo pipefail
shopt -s inherit_errexit   # like bashio 0.19.0, which run.sh runs under
# Git Bash copies instead of linking unless told otherwise; ignored elsewhere.
export MSYS=winsymlinks:sys

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
tmp_dir=$(cd "$(mktemp -d)" && pwd)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (persistent Claude): $*" >&2
    exit 1
}

log="$tmp_dir/log"
bashio::log.info() { printf 'info|%s\n' "$*" >> "$log"; }
bashio::log.warning() { printf 'warning|%s\n' "$*" >> "$log"; }
bashio::log.error() { printf 'error|%s\n' "$*" >> "$log"; }
auto_update=true
bashio::config() {
    case "$1" in
        use_persistent_claude) printf true ;;
        auto_update_claude_on_start) printf '%s' "$auto_update" ;;
        *) fail "read the option '$1'" ;;
    esac
}

printf 'flags\t\t: fpu sse4_2 popcnt\n' > "$tmp_dir/cpu-ok"
export CPU_CHECK_SCRIPT="$repo_root/claude-workbench/scripts/cpu-check.sh"
export CPU_CHECK_ARCH=x86_64 CPU_CHECK_CPUINFO="$tmp_dir/cpu-ok"
# shellcheck disable=SC2034  # read by the sourced run.sh
OPTION_READ_GAVE_UP="$tmp_dir/options-unanswered"
# shellcheck disable=SC2034  # read by the sourced run.sh
CLAUDE_RUN_SH_SKIP_MAIN=true
# shellcheck source=/dev/null
source "$repo_root/claude-workbench/run.sh"

# npm: installs a working Claude, or fails like without a network.
export NPM_CALLS="$tmp_dir/npm-calls" NPM_RESULT=ok
mkdir -p "$tmp_dir/bin"
cat > "$tmp_dir/bin/npm" << 'NPM_EOF'
#!/usr/bin/env bash
printf '%s|%s\n' "$NPM_CONFIG_PREFIX" "$*" >> "$NPM_CALLS"
[ "$NPM_RESULT" = ok ] || exit 1
package="$NPM_CONFIG_PREFIX/lib/node_modules/@anthropic-ai/claude-code"
mkdir -p "$NPM_CONFIG_PREFIX/bin" "$package"
printf '#!/bin/sh\necho 2.1.400\n' > "$NPM_CONFIG_PREFIX/bin/claude"
chmod +x "$NPM_CONFIG_PREFIX/bin/claude"
printf '{}\n' > "$package/package.json"
NPM_EOF
chmod +x "$tmp_dir/bin/npm"
PATH="$tmp_dir/bin:$PATH"

export PERSISTENT_CLAUDE_ROOT="$tmp_dir/npm"
export CLAUDE_BIN_LINK="$tmp_dir/usr/claude"
export CLAUDE_NATIVE_BIN_LINK="$tmp_dir/home/claude"
package_json="$PERSISTENT_CLAUDE_ROOT/lib/node_modules/@anthropic-ai/claude-code/package.json"
image_claude="$tmp_dir/image/claude"
mkdir -p "$tmp_dir/usr" "$tmp_dir/home" "$tmp_dir/image"
printf '#!/bin/sh\necho 2.1.300\n' > "$image_claude"
chmod +x "$image_claude"

# Called without ||, which would switch errexit off inside it: main() calls it
# the same way.
trap 'echo "FAIL (persistent Claude): a command failed in line $LINENO" >&2' ERR
start() {
    ln -sfn "$image_claude" "$CLAUDE_BIN_LINK"
    ln -sfn "$image_claude" "$CLAUDE_NATIVE_BIN_LINK"
    : > "$log"
    : > "$NPM_CALLS"
    setup_persistent_claude
}
expect_installed() {
    [ "$(wc -l < "$NPM_CALLS")" -eq 1 ] || fail "$1: npm ran $(wc -l < "$NPM_CALLS") times, expected once"
    grep -qxF "$PERSISTENT_CLAUDE_ROOT|install -g @anthropic-ai/claude-code@latest --prefer-online" "$NPM_CALLS" || \
        fail "$1: unexpected npm call: $(cat "$NPM_CALLS")"
    for link in "$CLAUDE_BIN_LINK" "$CLAUDE_NATIVE_BIN_LINK"; do
        [ "$(readlink "$link")" = "$PERSISTENT_CLAUDE_ROOT/bin/claude" ] || \
            fail "$1: $link leads to $(readlink "$link"); $(cat "$log")"
    done
}

# 1. After a restore, automatic update off and on.
for auto_update in false true; do
    rm -rf "$PERSISTENT_CLAUDE_ROOT"
    start
    expect_installed "restored, automatic update $auto_update"
done

# 2. Half of an install: a leftover package without the program, or the other
#    way round.
auto_update=false
rm "$PERSISTENT_CLAUDE_ROOT/bin/claude"
start
expect_installed "program missing"
rm "$package_json"
start
expect_installed "package.json missing"

# 3. Complete: the automatic update decides, as before.
start
[ ! -s "$NPM_CALLS" ] || fail "npm ran although nothing was missing and the update is off"
[ "$(readlink "$CLAUDE_BIN_LINK")" = "$PERSISTENT_CLAUDE_ROOT/bin/claude" ] || fail "a complete install was not used"
auto_update=true
start
expect_installed "automatic update"

# 4. Without a network: the image's Claude, said in the log; the next start
#    tries again.
for auto_update in false true; do
    rm -rf "$PERSISTENT_CLAUDE_ROOT"
    NPM_RESULT=offline
    start
    [ "$("$CLAUDE_BIN_LINK")" = 2.1.300 ] || fail "offline: the image's Claude is no longer in use"
    [ "$("$CLAUDE_NATIVE_BIN_LINK")" = 2.1.300 ] || fail "offline: claude in the terminal no longer starts"
    grep -q '^warning|.*Claude Code from the app image' "$log" || \
        fail "offline: the log does not say which Claude runs: $(cat "$log")"
    NPM_RESULT=ok
    start
    expect_installed "network back, automatic update $auto_update"
done

# 5. Complete but broken: not touched, and the log says how to get a fresh one.
auto_update=false
printf '#!/bin/sh\nexit 1\n' > "$PERSISTENT_CLAUDE_ROOT/bin/claude"
start
[ ! -s "$NPM_CALLS" ] || fail "a broken install was reinstalled without being asked"
[ "$("$CLAUDE_BIN_LINK")" = 2.1.300 ] || fail "a broken persistent Claude replaced the image's"
grep -qF "delete $PERSISTENT_CLAUDE_ROOT and restart the app" "$log" || \
    fail "the log does not say how to repair a broken install: $(cat "$log")"

echo "Persistent Claude suite passed"
