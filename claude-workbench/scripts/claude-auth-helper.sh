#!/bin/bash

# Claude login help, opened from the session picker: how to get the link out of
# the terminal and the code back in, then a normal `claude`.
#
# Until 3.6.7 it also took the code by hand or from a file and ran
# `echo "$code" | claude`. That cannot work: a code is only valid in the Claude
# that showed its link (PKCE), and this one is a new process. Nobody was logged
# in and the code ended up as the first message of the conversation (found and
# measured by owine, owine/claude-terminal-home-assistant#703 and
# owine/claude-terminal-home-assistant#707). So do not
# add a way to hand the code over here again.
# No line wider than 45 cells: that is what a phone shows
# (tests/test-auth-helper.sh).

# The file one of the old ways read. Overridable for tests only.
AUTH_CODE_FILE="${CLAUDE_AUTH_CODE_FILE:-/config/auth-code.txt}"

show_auth_menu() {
    clear
    echo "🔐 Claude login help"
    echo "════════════════════════════════════════"
    echo ""
    # The user's own file: named, not deleted and never read.
    if [ -e "$AUTH_CODE_FILE" ]; then
        echo "⚠️  An old login code file is still there."
        echo "It is not used any more, but it is in every"
        echo "Home Assistant backup. To delete it:"
        echo "  rm $AUTH_CODE_FILE"
        echo ""
    fi
    echo "Claude shows a login link and waits for the"
    echo "code. Paste the code into that same Claude:"
    echo "a code only works where its link came from."
    echo ""
    echo "Open the link:"
    echo "• 🔗 Copy link in the panel header, or"
    echo "• the notification in Home Assistant"
    echo ""
    echo "Paste the code:"
    echo "• Ctrl+Shift+V, Cmd+V or right-click"
    echo "• phone: long-press, then Paste"
    echo ""
    echo "Already logged in? Type /login in Claude."
    echo ""
    echo "  1) 🔄 Start Claude and log in"
    echo "  2) ❌ Back to the menu"
    echo ""
}

main() {
    local choice
    while true; do
        show_auth_menu

        echo -n "Enter your choice [1-2]: "
        read -r choice || exit 1  # end of input: nothing left to choose

        case "$choice" in
            1) exec claude ;;
            2) exit 0 ;;
            *)
                echo "❌ Invalid choice"
                sleep 1
                ;;
        esac
    done
}

main "$@"
