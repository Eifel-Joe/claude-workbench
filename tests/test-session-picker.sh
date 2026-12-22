#!/usr/bin/env bash
# The session picker's frame and labels need 64 columns, a phone in portrait
# shows about 45 (n57). Layout and redraw: Neil Sleightholm,
# ESJavadex/claude-code-ha#85. Added here: what was typed stays visible.
# The real tmux is covered by tests/ci-boot-smoke.sh.
set -euo pipefail

repo_root=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
# shellcheck source=tests/lib-cells.sh
source "$repo_root/tests/lib-cells.sh"
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT

fail() {
    echo "FAIL (session picker): $*" >&2
    exit 1
}

claude_calls="$tmp_dir/claude-calls"
printf '#!/bin/sh\necho "$@" >> "%s"\necho "2.1.319 (Claude Code)"\n' "$claude_calls" > "$tmp_dir/claude"
chmod +x "$tmp_dir/claude"
export CLAUDE_BIN="$tmp_dir/claude" CPU_CHECK_SCRIPT=/nonexistent
# A pinned version is its own "latest", so nothing asks the network.
export CLAUDE_NPM_SPEC=@anthropic-ai/claude-code@2.1.319
# shellcheck disable=SC2034  # read by the sourced picker
CLAUDE_PICKER_SKIP_MAIN=true
# The picker runs without nounset and errexit in production.
set +eu
# shellcheck source=/dev/null
source "$repo_root/claude-workbench/scripts/claude-session-picker.sh"

# The terminal: its size is what the file says, stty answers like the real one.
size_file="$tmp_dir/size"
stty() {
    if [ "$1" = size ]; then cat "$size_file"; fi
}
clear() { echo "<clear>"; }

# menu COLUMNS - header and menu as the picker draws them.
menu() {
    echo "40 $1" > "$size_file"
    compute_menu_numbers
    load_menu_facts
    show_banner
    show_menu
}

# --- layout ---

for persistent in false true; do
    export USE_PERSISTENT_CLAUDE=$persistent
    compute_menu_numbers
    at="persistent=$persistent"

    narrow=$(menu 45)
    [ "$(widest <<< "$narrow")" -le 45 ] || fail "$at: a line is $(widest <<< "$narrow") cells wide at 45 columns: $narrow"
    case "$narrow" in *╔*) fail "$at: the wide frame at 45 columns" ;; esac
    grep -q 'Session Picker' <<< "$narrow" || fail "$at: narrow header missing"
    grep -qx 'Claude Code: 2.1.319' <<< "$narrow" || fail "$at: narrow version line missing: $narrow"

    wide=$(menu 64)
    [ "$(menu 63 | grep -c ╔)" = 0 ] || fail "$at: the wide frame at 63 columns"
    [ "$(grep -e ╔ -e ║ -e ╚ <<< "$wide" | cells | sort -u)" = 64 ] || fail "$at: the frame is crooked: $wide"
    grep -q 'Claude Code version: 2.1.319 (Claude Code)' <<< "$wide" || fail "$at: wide version line changed"
    grep -q '  2) ⏩ Continue most recent conversation (-c)' <<< "$wide" || fail "$at: wide labels changed"

    # The same numbers for the same things in both.
    for entry in '1) 🆕' '2) ⏩' '3) 📋' '4) 🔧' '5) 🔐' '6) 🐙' "$NUM_BASH) 🐚" "$NUM_EXIT) ❌"; do
        [[ $narrow == *"  $entry "* ]] || fail "$at: '$entry' missing in the narrow menu"
        [[ $wide == *"  $entry "* ]] || fail "$at: '$entry' missing in the wide menu"
    done
    # One or two cells wide, depending on the terminal: nothing lines up after it.
    case "$narrow$wide" in *⚙*) fail "$at: the menu uses the gear" ;; esac
    if [ "$persistent" = true ]; then
        grep -A1 -x '  7) 🔄 Update Claude Code' <<< "$narrow" | grep -qx '        2.1.319, up to date' || \
            fail "narrow update entry: $narrow"
        grep -qx '  7) 🔄 Update Claude Code (2.1.319, up to date)' <<< "$wide" || fail "wide update entry: $wide"
    fi
done

[ "$wide" = "$(menu 80)" ] || fail "64 and 80 columns differ"

# No answer about the size: assume the usual 80 columns.
for answer in '' '0 0' 'garbage' '24'; do
    echo "$answer" > "$size_file"
    [ "$(term_cols)" = 80 ] || fail "'$answer' from stty gives $(term_cols) columns, not 80"
done
[ "$(stty() { return 1; }; term_cols)" = 80 ] || fail "a failing stty does not give 80 columns"

# GitHub login: no layout of its own, so its fixed lines must fit as they are.
lines=$(sed -n '/^launch_github_auth()/,/^}/p' "$repo_root/claude-workbench/scripts/claude-session-picker.sh" | \
    sed -n 's/^ *\(echo\|printf\) "\([^$]*\)".*/\2/p')
[ "$(grep -c . <<< "$lines")" -gt 10 ] || fail "GitHub login lines not found"
# Sentences without a layout may wrap.
lines=$(grep -vE 'is not installed|Restart the app|Authentication may have failed' <<< "$lines")
[ "$(widest <<< "$lines")" -le 45 ] || fail "a line of the GitHub login is $(widest <<< "$lines") cells wide: $lines"

# --- typing a choice ---

export USE_PERSISTENT_CLAUDE=true
echo '40 80' > "$size_file"
compute_menu_numbers
load_menu_facts

# choose INPUT - the choice for that input, typed at once.
choose() {
    # shellcheck disable=SC2059  # the input is the format on purpose
    printf "$1" | get_user_choice 2> "$tmp_dir/err"
}
expect_choice() {
    local got
    got=$(choose "$1")
    [ "$got" = "$2" ] || fail "input '$1' gives '$got', not '$2'"
}
expect_choice '\n' 1
expect_choice '3\n' 3
expect_choice '4\1772\n' 2
expect_choice '4\b2\n' 2
expect_choice '\177\1775\n' 5
expect_choice ' 6 \n' 6
expect_choice 'x\n' x
# Enter as it arrives when a crashed Claude left the terminal in raw mode.
expect_choice '3\r5\n' 3
expect_choice '12\n' 12
# The arrows of a keyboard and of the key bar, in both modes, and a paste.
expect_choice '\033[A5\n' 5
expect_choice '\033OA5\n' 5
expect_choice '\0335\n' 5
expect_choice '\033[200~5\033[201~\n' 5
expect_choice '\0045\n' 5
# End of input: at once, without waiting for a time limit.
SECONDS=0
expect_choice '' 1
expect_choice '7' 7
[ "$SECONDS" -lt 5 ] || fail "the end of the input is not noticed"

# Typed, then the phone is turned: redrawn, "3" still there, nothing asked again.
mkfifo "$tmp_dir/keys"
: > "$claude_calls"
get_user_choice < "$tmp_dir/keys" > "$tmp_dir/choice" 2> "$tmp_dir/err" &
picker=$!
exec 3> "$tmp_dir/keys"
printf 3 >&3
sleep 0.5
grep -q '(default: 1): 3$' "$tmp_dir/err" || fail "the typed 3 is not shown: $(cat "$tmp_dir/err")"
if grep -q '<clear>' "$tmp_dir/err"; then fail "redrawn although nothing changed"; fi
echo '40 45' > "$size_file"
for _ in $(seq 1 50); do
    grep -q '<clear>' "$tmp_dir/err" && break
    sleep 0.1
done
sleep 0.3
redrawn=$(sed '0,/<clear>/d' "$tmp_dir/err")
case "$redrawn" in *╔*) fail "still the wide frame after the redraw" ;; esac
grep -q '  5) 🔐 Claude login help' <<< "$redrawn" || fail "no narrow menu after the change: $redrawn"
[ "$(tail -n 1 <<< "$redrawn")" = "Enter your choice [1-9] (default: 1): 3" ] || \
    fail "the typed 3 is gone after the redraw: $(tail -n 1 <<< "$redrawn")"
printf '\n' >&3
exec 3>&-
wait "$picker"
[ "$(cat "$tmp_dir/choice")" = 3 ] || fail "the choice after the redraw is '$(cat "$tmp_dir/choice")'"
[ "$(grep -c '<clear>' "$tmp_dir/err")" = 1 ] || fail "redrawn more than once"
[ ! -s "$claude_calls" ] || fail "the redraw started Claude again"

# --- after a crashed Claude ---

# Claude puts the terminal in raw mode. If it dies there, the menu neither saw
# Enter nor showed what was typed (ESJavadex/claude-code-ha#32, #36). The real
# tmux is covered by tests/ci-boot-smoke.sh.
mkdir "$tmp_dir/bin"
cat > "$tmp_dir/bin/stty" << 'STUB_EOF'
#!/bin/sh
case "$1" in
    size) echo "40 80" ;;
    sane) printf '<sane>'; [ -z "$NO_TERMINAL" ] ;;
esac
STUB_EOF
printf '#!/bin/sh\nprintf "<clear>"\n' > "$tmp_dir/bin/clear"
chmod +x "$tmp_dir/bin/stty" "$tmp_dir/bin/clear"
# run_picker KEYS - the whole program, its screen in $tmp_dir/screen.
run_picker() {
    # shellcheck disable=SC2059  # the keys are the format on purpose
    printf "$1" | env -u CLAUDE_PICKER_SKIP_MAIN PATH="$tmp_dir/bin:$PATH" USE_PERSISTENT_CLAUDE=true timeout 30 \
        bash "$repo_root/claude-workbench/scripts/claude-session-picker.sh" > "$tmp_dir/screen" 2>&1
}
reset_and_drawn=$'<sane>\e[?1049l\ec<clear>'
# An unknown choice, Enter, then the menu again: both times reset first.
run_picker 'x\n\n9\n' || fail "the picker did not end: $(cat "$tmp_dir/screen")"
[ "$(grep -cF "$reset_and_drawn" "$tmp_dir/screen")" = 2 ] || \
    fail "the terminal is not reset before every menu: $(cat -v "$tmp_dir/screen")"
# Not a terminal: no control characters into a file or a pipe.
NO_TERMINAL=1 run_picker '9\n' || fail "the picker needs a terminal"
if grep -q $'\ec' "$tmp_dir/screen"; then fail "reset sequences although there is no terminal"; fi

echo "Session picker suite passed"
