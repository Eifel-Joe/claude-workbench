#!/bin/bash

# Claude Session Picker - Interactive menu for choosing Claude session type
# Provides options for new session, continue, resume, manual command, or regular shell

CLAUDE_BIN="${CLAUDE_BIN:-/usr/local/bin/claude}"
# CPU check shared with run.sh and the health check (cpu-check.sh).
# shellcheck source=/dev/null
[ -f "${CPU_CHECK_SCRIPT:-/opt/scripts/cpu-check.sh}" ] && . "${CPU_CHECK_SCRIPT:-/opt/scripts/cpu-check.sh}"

# Missing CPU flags for Claude Code, empty when it can run (or cpu-check.sh
# is absent). Claude hangs without a word on such a CPU, so nothing below
# may run the binary then - not even for its version.
claude_cpu_missing() {
    command -v claude_cpu_missing_flags >/dev/null 2>&1 || return 0
    claude_cpu_missing_flags
}

# Explains and waits when Claude cannot run here; returns 1 then.
claude_runs_here() {
    local missing
    missing=$(claude_cpu_missing)
    [ -z "$missing" ] && return 0
    echo ""
    claude_cpu_explain "$missing"
    echo ""
    printf "Press Enter to return to menu..." >&2
    read -r
    return 1
}

# Get Claude flags from environment
get_claude_flags() {
    local flags=""
    if [ "${CLAUDE_DANGEROUS_MODE}" = "true" ]; then
        flags="--dangerously-skip-permissions"
        echo "⚠️  Running in DANGEROUS mode (unrestricted file access)" >&2
        # Set IS_SANDBOX=1 to allow dangerous mode when running as root
        export IS_SANDBOX=1
    fi
    echo "$flags"
}

# The frame and the full labels need 64 columns. A phone in portrait shows about
# 45, where they wrapped into a broken picture, so narrow terminals get a short
# form (n57; Neil Sleightholm, ESJavadex/claude-code-ha#85).
PICKER_WIDE_COLS=64

# Width of the terminal on stdin. stty, because the image has no tput. Without
# an answer (no terminal) the usual 80.
term_cols() {
    local size cols
    size=$(stty size 2>/dev/null) || size=''
    cols=${size#* }
    case "$cols" in
        ''|*[!0-9]*|0) cols=80 ;;
    esac
    [ "$size" != "$cols" ] || cols=80  # one number only: not a size
    echo "$cols"
}

# The width the menu is drawn for, so header and menu agree and the wait for a
# choice notices a change since then.
is_narrow() {
    [ "${MENU_COLS:-80}" -lt "$PICKER_WIDE_COLS" ]
}

# Claude puts the terminal in raw mode and turns on mouse and keyboard reports.
# When it dies without undoing that (crash, kill, out of memory), the menu never
# saw Enter and showed nothing that was typed, so it looked frozen (ESJavadex,
# ESJavadex/claude-code-ha@ef8f83cb, #32, #36). ESC c clears every mode at once,
# in tmux too (screen_write_reset), so no list of modes can fall behind Claude;
# it only does not leave the alternate screen, hence the first sequence.
# In main() before each menu, not in show_banner(): a redraw while the choice is
# being typed would switch the line mode back on under get_user_choice.
reset_terminal() {
    stty sane 2>/dev/null || return 0  # not a terminal
    printf '\033[?1049l\033c'
}

show_banner() {
    MENU_COLS=$(term_cols)
    clear
    if is_narrow; then
        local rule
        printf -v rule '%*s' "$MENU_COLS" ''
        echo "🤖 Claude Workbench · Session Picker"
        echo "${rule// /═}"
        echo ""
        return
    fi
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║                    🤖 Claude Workbench                       ║"
    echo "║                   Interactive Session Picker                 ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo ""
}

# Only offer the manual update option when run.sh has set up a persistent
# Claude install (use_persistent_claude: true) for it to update.
is_persistent_claude_enabled() {
    [ "${USE_PERSISTENT_CLAUDE:-false}" = "true" ]
}

# Menu item numbers shift depending on whether the update option is shown,
# so both the menu display and the choice handling read from these.
compute_menu_numbers() {
    if is_persistent_claude_enabled; then
        NUM_UPDATE=7
        NUM_BASH=8
        NUM_EXIT=9
    else
        NUM_UPDATE=""
        NUM_BASH=7
        NUM_EXIT=8
    fi
}

LATEST_VERSION_CACHE="${XDG_CACHE_HOME:-/data/.cache}/claude-latest-version"
LATEST_VERSION_TTL=3600

# "2.1.226 (Claude Code)" -> "2.1.226"; nothing unless it looks like a
# version, so an error message never reaches the "up to date" comparison.
get_installed_version() {
    [ -z "$(claude_cpu_missing)" ] || return 0
    [ -x "$CLAUDE_BIN" ] || return 0
    "$CLAUDE_BIN" --version 2>/dev/null | awk 'NR==1 && $1 ~ /^[0-9]/ {print $1}'
}

# Version line for the menu; never runs the binary where it would hang.
claude_version_label() {
    local missing
    missing=$(claude_cpu_missing)
    if [ -n "$missing" ]; then
        echo "not supported on this CPU (missing: $missing)"
    elif [ -x "$CLAUDE_BIN" ]; then
        "$CLAUDE_BIN" --version 2>/dev/null || echo "unknown"
    else
        echo "unknown"
    fi
}

# The version the Update option would install. A pinned spec is its
# own answer; otherwise ask the npm registry, cached so the menu redraw loop
# does not hit the network every time. Prints nothing when it cannot tell.
get_latest_version() {
    local spec="${CLAUDE_NPM_SPEC:-@anthropic-ai/claude-code@latest}"
    local pinned="${spec##*@}"
    case "$pinned" in
        [0-9]*) echo "$pinned"; return 0 ;;
    esac

    local now cached_at cached_version
    now=$(date +%s)
    if [ -f "$LATEST_VERSION_CACHE" ]; then
        read -r cached_at cached_version < "$LATEST_VERSION_CACHE"
        if [ -n "$cached_version" ] && [ $((now - ${cached_at:-0})) -lt "$LATEST_VERSION_TTL" ]; then
            echo "$cached_version"
            return 0
        fi
    fi

    local latest
    latest=$(curl -fsS --max-time 3 https://registry.npmjs.org/@anthropic-ai/claude-code/latest 2>/dev/null | jq -r '.version // empty' 2>/dev/null)
    if [ -n "$latest" ]; then
        mkdir -p "$(dirname "$LATEST_VERSION_CACHE")" 2>/dev/null
        echo "$now $latest" > "$LATEST_VERSION_CACHE" 2>/dev/null
        echo "$latest"
    fi
}

# True when $1 is strictly newer than $2.
version_is_newer() {
    [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n 1)" = "$1" ]
}

update_menu_label() {
    local installed latest
    installed=$(get_installed_version)
    latest=$(get_latest_version)

    if [ -z "$latest" ]; then
        echo "Update Claude Code (latest version unknown)"
    elif [ -z "$installed" ]; then
        # Unknown installed version is not "up to date". On a CPU without
        # x86-64-v2 the version is deliberately not asked for (cpu-check.sh);
        # otherwise the binary is missing or printed no version.
        if [ -n "$(claude_cpu_missing)" ]; then
            echo "Update Claude Code (latest $latest; installed version not checked on this CPU)"
        else
            echo "Update Claude Code (latest $latest; installed version unknown)"
        fi
    elif version_is_newer "$latest" "$installed"; then
        echo "Update Claude Code ($installed → $latest available)"
    else
        echo "Update Claude Code ($installed, up to date)"
    fi
}

# What the menu says about Claude: runs it and may ask the npm registry, so once
# per menu and not for every redraw.
load_menu_facts() {
    MENU_VERSION=$(claude_version_label)
    MENU_UPDATE_LABEL=""
    if is_persistent_claude_enabled; then
        MENU_UPDATE_LABEL=$(update_menu_label)
    fi
}

# 🔧, not the gear with its emoji selector: that one is one cell wide in some
# terminals and two in others, so the text after it never lines up everywhere.
show_menu() {
    if is_narrow; then
        echo "Claude Code: ${MENU_VERSION% (Claude Code)}"
        echo ""
        echo "Choose a session:"
        echo ""
        echo "  1) 🆕 New session (default)"
        echo "  2) ⏩ Continue last conversation (-c)"
        echo "  3) 📋 Resume a conversation (-r)"
        echo "  4) 🔧 Custom command (manual flags)"
        echo "  5) 🔐 Claude login help"
        echo "  6) 🐙 GitHub CLI login"
        if is_persistent_claude_enabled; then
            local detail=${MENU_UPDATE_LABEL#Update Claude Code (}
            echo "  ${NUM_UPDATE}) 🔄 Update Claude Code"
            echo "        ${detail%)}"
        fi
        echo "  ${NUM_BASH}) 🐚 Bash shell"
        echo "  ${NUM_EXIT}) ❌ Exit"
        echo ""
        return
    fi

    echo "Claude Code version: $MENU_VERSION"
    echo ""
    echo "Choose your Claude session type:"
    echo ""
    echo "  1) 🆕 New interactive session (default)"
    echo "  2) ⏩ Continue most recent conversation (-c)"
    echo "  3) 📋 Resume from conversation list (-r)"
    echo "  4) 🔧 Custom Claude command (manual flags)"
    echo "  5) 🔐 Claude authentication helper"
    echo "  6) 🐙 GitHub CLI login (gh auth)"
    if is_persistent_claude_enabled; then
        echo "  ${NUM_UPDATE}) 🔄 ${MENU_UPDATE_LABEL}"
    fi
    echo "  ${NUM_BASH}) 🐚 Drop to bash shell"
    echo "  ${NUM_EXIT}) ❌ Exit"
    echo ""
}

show_prompt() {
    printf "Enter your choice [1-%s] (default: 1): " "$NUM_EXIT"
}

# Prints the choice; everything on screen goes to stderr. A subshell, so the
# terminal's settings and the trap that restores them end with it.
#
# The menu is often drawn before anyone sees it: at the start of the app tmux has
# 80 columns until a browser connects. So the width is checked every second, and
# the menu is drawn again when it changed.
# Read key by key instead of line by line, because a line that is only half typed
# stays invisible after a redraw: whoever typed 3, turned the phone and typed 3
# again chose "33". `read -e` would show it, but loses it at every time limit.
# See tests/test-session-picker.sh and, for the real tmux, tests/ci-boot-smoke.sh.
get_user_choice() (
    typed=""
    escape=""
    drawn_cols=${MENU_COLS:-$(term_cols)}

    saved_tty=$(stty -g 2>/dev/null)
    if [ -n "$saved_tty" ]; then
        trap 'stty "$saved_tty"' EXIT  # also on Ctrl+C
        stty -icanon -echo
    fi

    show_prompt >&2
    while :; do
        status=0
        IFS= read -rsn1 -t 1 key || status=$?
        if [ "$status" -eq 0 ]; then
            # Enter; a carriage return where the terminal does not translate it.
            [ -n "$key" ] && [ "$key" != $'\r' ] || break
            # Arrow keys and paste markers arrive as several characters: skip all.
            case "$escape$key" in
                $'\e[') escape=csi; continue ;;
                $'\eO') escape=ss3; continue ;;
                csi[[:alpha:]~@]|ss3?) escape=""; continue ;;
                csi?) continue ;;
            esac
            escape=""
            case "$key" in
                $'\e') escape=$key ;;
                $'\177'|$'\b')
                    if [ -n "$typed" ]; then
                        typed=${typed%?}
                        printf '\b \b' >&2
                    fi
                    ;;
                [[:cntrl:]]) ;;
                *)
                    typed+=$key
                    printf '%s' "$key" >&2
                    ;;
            esac
            continue
        fi
        # Over 128 is the time limit, anything else the end of the input.
        [ "$status" -gt 128 ] || break
        if [ "$(term_cols)" != "$drawn_cols" ]; then
            { show_banner; show_menu; show_prompt; printf '%s' "$typed"; } >&2
            drawn_cols=$MENU_COLS
        fi
    done
    echo "" >&2

    # Default to 1 if empty; the choice without spaces.
    typed=${typed//[[:space:]]/}
    echo "${typed:-1}"
)

launch_claude_new() {
    claude_runs_here || return 0
    local flags=$(get_claude_flags)
    echo "🚀 Starting new Claude session..."
    sleep 1
    "$CLAUDE_BIN" $flags
    # Returns here when Claude exits, loop in main() shows menu again
}

launch_claude_continue() {
    claude_runs_here || return 0
    local flags=$(get_claude_flags)
    echo "⏩ Continuing most recent conversation..."
    sleep 1
    "$CLAUDE_BIN" -c $flags
}

launch_claude_resume() {
    claude_runs_here || return 0
    local flags=$(get_claude_flags)
    echo "📋 Opening conversation list for selection..."
    sleep 1
    "$CLAUDE_BIN" -r $flags
}

launch_claude_custom() {
    claude_runs_here || return 0
    local base_flags=$(get_claude_flags)
    echo ""
    echo "Enter your Claude command (e.g., 'claude --help' or 'claude -p \"hello\"'):"
    echo "Available flags: -c (continue), -r (resume), -p (print), --model,"
    echo "                 --dangerously-skip-permissions, etc."
    if [ "${CLAUDE_DANGEROUS_MODE}" = "true" ]; then
        echo "Note: --dangerously-skip-permissions will be automatically added"
    fi
    echo -n "> claude "
    read -r custom_args

    if [ -z "$custom_args" ]; then
        echo "No arguments provided. Starting default session..."
        launch_claude_new
    else
        echo "🚀 Running: claude $custom_args $base_flags"
        sleep 1
        eval "\"\$CLAUDE_BIN\" $custom_args $base_flags"
    fi
}

launch_update_claude() {
    local persistent_root="${PERSISTENT_CLAUDE_ROOT:-/data/npm}"
    local claude_link="${CLAUDE_BIN_LINK:-/usr/local/bin/claude}"
    local claude_npm_spec="${CLAUDE_NPM_SPEC:-@anthropic-ai/claude-code@latest}"
    local persistent_bin="$persistent_root/bin/claude"
    # Same link run.sh's setup_persistent_claude overrides: $HOME/.local/bin is
    # earlier on PATH than $claude_link, so without it a plain "claude" typed in
    # the bash shell keeps resolving to the build-time binary after an update.
    local native_bin_link="${CLAUDE_NATIVE_BIN_LINK:-/data/home/.local/bin/claude}"

    echo "🔄 Updating Claude Code (${claude_npm_spec})..."
    if NPM_CONFIG_PREFIX="$persistent_root" npm install -g "$claude_npm_spec" --prefer-online; then
        rm -f "$LATEST_VERSION_CACHE"
        if [ -x "$persistent_bin" ]; then
            ln -sf "$persistent_bin" "$claude_link"
            ln -sf "$persistent_bin" "$native_bin_link"
            local new_version="installed (cannot run on this CPU)"
            if [ -z "$(claude_cpu_missing)" ]; then
                new_version=$("$claude_link" --version 2>/dev/null || echo "unknown")
            fi
            echo "✅ Claude Code updated: $new_version"
        else
            echo "⚠️  Update ran but no binary was found at $persistent_bin"
        fi
    else
        echo "❌ Update failed. Keeping the existing installed version."
    fi

    printf "Press Enter to return to menu..." >&2
    read -r
}

launch_auth_helper() {
    # The helper execs claude.
    claude_runs_here || return 0
    echo "🔐 Opening the Claude login help..."
    sleep 1
    /opt/scripts/claude-auth-helper.sh
}

launch_github_auth() {
    echo ""
    echo "🐙 GitHub CLI Authentication"
    echo "════════════════════════════"
    echo ""

    # Check if gh is installed
    if ! command -v gh &>/dev/null; then
        echo "❌ GitHub CLI (gh) is not installed!"
        echo "   Restart the app to reinstall it, or run: persist-install github-cli"
        echo ""
        printf "Press Enter to return to menu..." >&2
        read -r
        return
    fi

    # Check current auth status
    echo "Checking current authentication status..."
    echo ""
    if gh auth status 2>/dev/null; then
        echo ""
        echo "✅ You are already authenticated!"
        echo ""
        echo "Options:"
        echo "  1) Keep current login"
        echo "  2) Login to a different account"
        echo ""
        printf "Choice [1-2] (default: 1): " >&2
        read -r auth_choice

        if [ "$auth_choice" != "2" ]; then
            echo ""
            printf "Press Enter to return to menu..." >&2
            read -r
            return
        fi
    fi

    echo ""
    echo "Choose authentication method:"
    echo ""
    echo "  1) 🌐 Browser login"
    echo "  2) 🔑 Token login (recommended)"
    echo ""
    printf "Choice [1-2] (default: 2): " >&2
    read -r method_choice

    echo ""
    if [ "$method_choice" = "1" ]; then
        echo "Starting browser authentication..."
        gh auth login --web
    else
        echo "To create a personal access token:"
        echo ""
        echo "  1. Open https://github.com/settings/tokens"
        echo "  2. Click 'Generate new token (classic)'"
        echo "  3. Select scopes: repo, read:org, workflow"
        echo "  4. Generate and copy the token"
        echo ""
        gh auth login --with-token <<< "$(read -rsp 'Paste your token: ' token; echo "$token")" 2>/dev/null || {
            # Fallback to interactive if the above fails
            echo ""
            gh auth login -p https -h github.com
        }
    fi

    echo ""
    echo "Verifying authentication..."
    if gh auth status 2>/dev/null; then
        echo ""
        echo "✅ GitHub authentication successful!"
        echo "   Credentials saved to: $GH_CONFIG_DIR"
        echo "   They will persist across reboots."
    else
        echo ""
        echo "⚠️  Authentication may have failed. Try again or use 'gh auth login' from bash."
    fi

    echo ""
    printf "Press Enter to return to menu..." >&2
    read -r
}

launch_bash_shell() {
    echo "🐚 Dropping to bash shell..."
    echo "Tip: Run 'claude' manually, type 'exit' to return to this menu"
    sleep 1
    bash
    # Returns here when user types 'exit', loop in main() shows menu again
}

exit_session_picker() {
    echo "👋 Goodbye!"
    exit 0
}

# Main execution flow
main() {
    while true; do
        compute_menu_numbers
        reset_terminal
        show_banner
        load_menu_facts
        show_menu
        choice=$(get_user_choice)

        case "$choice" in
            1)
                launch_claude_new
                ;;
            2)
                launch_claude_continue
                ;;
            3)
                launch_claude_resume
                ;;
            4)
                launch_claude_custom
                ;;
            5)
                launch_auth_helper
                ;;
            6)
                launch_github_auth
                ;;
            "$NUM_UPDATE")
                if is_persistent_claude_enabled; then
                    launch_update_claude
                fi
                ;;
            "$NUM_BASH")
                launch_bash_shell
                ;;
            "$NUM_EXIT")
                exit_session_picker
                ;;
            *)
                echo ""
                echo "❌ Invalid choice: '$choice'"
                echo "Please select a number between 1-${NUM_EXIT}"
                echo ""
                printf "Press Enter to continue..." >&2
                read -r
                ;;
        esac
    done
}

# Run main function (tests source this file with CLAUDE_PICKER_SKIP_MAIN=true)
[ "${CLAUDE_PICKER_SKIP_MAIN:-}" = true ] || main "$@"
