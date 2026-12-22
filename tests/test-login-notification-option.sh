#!/usr/bin/env bash
# The option login_notification reaches the image service as LOGIN_NOTIFICATION
# (image-service/login-notifier.js). Every Home Assistant user sees the
# notification, so an option that cannot be read leaves it off: whoever
# switched it off must not get it back because the Supervisor had a bad moment.
set -euo pipefail
shopt -s inherit_errexit   # like bashio 0.19.0, which run.sh runs under

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
run_sh="$repo_root/claude-workbench/run.sh"
tmp_dir=$(cd "$(mktemp -d)" && pwd)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (login notification option): $*" >&2
    exit 1
}

log="$tmp_dir/log"
bashio::log.info() { :; }
bashio::log.warning() { printf '%s\n' "$*" >> "$log"; }
bashio::log.error() { :; }

# What bashio::config does with the option: print it, or fail.
answer=''
bashio::config() {
    [ "$1" = login_notification ] || fail "read the option '$1'"
    [ "$answer" != error ] || return 1
    printf '%s' "$answer"
}

# shellcheck disable=SC2034  # read by the sourced run.sh
OPTION_READ_GAVE_UP="$tmp_dir/options-unanswered"
# shellcheck disable=SC2034  # read by the sourced run.sh
CLAUDE_RUN_SH_SKIP_MAIN=true
# shellcheck source=/dev/null
source "$run_sh"

# OPTION EXPECTED WARNINGS
check() {
    answer="$1"
    unset LOGIN_NOTIFICATION
    : > "$log"
    export_login_notification
    seen=$(bash -c 'printf %s "${LOGIN_NOTIFICATION-unset}"')
    [ "$seen" = "$2" ] || fail "option '$1' arrives as '$seen', expected '$2'"
    [ "$(wc -l < "$log")" -eq "$3" ] || fail "option '$1': expected $3 warnings, got: $(cat "$log")"
}
check true true 0
check false false 0
check error false 1
check '' false 1
check null false 1
grep -q 'login_notification could not be read' "$log" || fail "the warning does not name the option: $(cat "$log")"

# grep without -q: an early exit would SIGPIPE sed under pipefail.
lines=$(sed -n '/^start_image_service() {/,/^}/p' "$run_sh" | grep -n -E '^ +(export_login_notification|run_image_service_supervised .*)$' || true)
case "$lines" in
    *export_login_notification*run_image_service_supervised*) ;;
    *) fail "start_image_service must call export_login_notification before it starts the service: $lines" ;;
esac

echo "Login notification option suite passed"
