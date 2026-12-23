#!/usr/bin/env bash
# CI only (needs Docker; not part of run-tests.sh): boot the real image the way
# the Supervisor would, but against a Supervisor that accepts connections and
# never answers (3.6.1, n11). The first option read runs into read_option's
# time limit and fails - the path bashio 0.19.0 (Alpine 3.24 base) turned into
# a startup abort - and the others take their default at once. /data is seeded like an
# install coming from Alpine 3.21: a Python 3.12 venv with one package, and a
# broken copy of libstdc++ that persist-install might have left in
# /data/packages/lib. A second start then finds a broken copy again WITHOUT a
# release change (n10): the app's services must not load it, and same-named
# copies of node and curl in /data/packages/bin must not be run by startup or
# the services (n20). A third start runs against a Supervisor that answers
# (tests/ci-fake-supervisor.js): the real bashio meets missing options (n21),
# the Home Assistant plugin gets installed (p19) and the status line reads Home
# Assistant through http://supervisor with the token (p18).
#
# 3.6.6: the network has the Supervisor's real addresses, so the third start
# also shows who may open the panel and the terminal (p24). The first start has
# a venv.py lying in /config (n53) and asks the real tmux about the clipboard
# (n52); the fourth one finds an old `claude update` (p25).
#
# 3.6.7: the third start names its version (p22) and posts Claude's login link
# as a notification, first from a made-up login screen, then from the real
# Claude in the image (p23). The last two starts have /data as a restored backup
# leaves it, without /data/npm: once without internet, once with (p09).
#
# 3.6.8: the third start opens the session picker at 80 columns, as it is drawn
# before a browser connects, and makes the window as narrow as a phone (n57).
# Then the menu once more, in a terminal as a crashed Claude leaves it.
#
# Approach from heytcass (d50e6c0d, heytcass/home-assistant-addons#139: boot
# without a Supervisor) and unsnow-iac (4eaad373: run `claude --version` to
# catch musl loader errors).
#
# Usage: tests/ci-boot-smoke.sh IMAGE
set -euo pipefail

image="${1:?usage: ci-boot-smoke.sh IMAGE}"
tests_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
name=wb-boot
silent=wb-supervisor
network=wb-net
offline_network=wb-offline
app_network=$network
work=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/wb-boot.XXXXXX")
data="$work/data"
config="$work/config"

fail() {
    echo "::error::$*"
    echo "=== container log ==="
    docker logs "$name" 2>&1 || true
    exit 1
}
cleanup() {
    docker rm -f "$name" "$silent" >/dev/null 2>&1 || true
    docker network rm "$network" "$offline_network" >/dev/null 2>&1 || true
}
trap cleanup EXIT

in_image() {
    docker run --rm --entrypoint /bin/sh "$image" -c "$1"
}
in_container() {
    docker exec "$name" /bin/sh -c "$1"
}

# --- 1. What the image contains -----------------------------------------------

release=$(in_image 'cat /etc/alpine-release')
case "$release" in
    3.24.*) ;;
    *) fail "base image is Alpine $release, expected 3.24.x" ;;
esac
python=$(in_image "python3 -c 'import sys; print(\"%d.%d\" % sys.version_info[:2])'")
[ "$python" = "3.14" ] || fail "python3 is $python, expected 3.14"
node_major=$(in_image "node -p 'process.versions.node.split(\".\")[0]'")
[ "$node_major" = "24" ] || fail "node major is $node_major, expected 24"
tmux_version=$(in_image 'tmux -V')
case "$tmux_version" in
    "tmux 3.7"*) ;;
    *) fail "tmux is '$tmux_version', expected 3.7" ;;
esac
# Claude Code's native binary needs musl 1.2.5 or newer.
musl=$(in_image 'ldd 2>&1 || true' | sed -n 's/^Version \([0-9.]*\).*/\1/p')
[ -n "$musl" ] || fail "could not read the musl version"
[ "$(printf '%s\n' 1.2.5 "$musl" | sort -V | head -n 1)" = "1.2.5" ] || \
    fail "musl $musl is older than 1.2.5"
if ! claude_out=$(timeout 60 docker run --rm --entrypoint claude \
        -e HOME=/tmp -e DISABLE_AUTOUPDATER=1 "$image" --version 2>&1); then
    fail "claude --version failed: $claude_out"
fi
case "$claude_out" in
    *"symbol not found"*|*"Error relocating"*) fail "musl loader error: $claude_out" ;;
esac
plugin_dir=/opt/claude-plugins/claude-homeassistant-plugins
plugin_version=$(in_image "jq -r .version $plugin_dir/homeassistant-config/.claude-plugin/plugin.json")
[ "$plugin_version" = "2.1.4" ] || fail "the bundled Home Assistant plugin is '$plugin_version', expected 2.1.4"
in_image "[ -f $plugin_dir/LICENSE ]" || fail "the Home Assistant plugin's LICENSE is missing from the image"
preview=$(in_image 'HA_STATUSLINE_CACHE_DIR=/tmp/sl /opt/scripts/ha-statusline.sh --preview') || \
    fail "ha-statusline --preview failed"
case "$preview" in
    *"Opus 5.5"*) ;;
    *) fail "ha-statusline --preview shows no model: $preview" ;;
esac
# n30: the package name rules judged by the image's bash on musl (the unit
# tests run them with glibc): taken from /run.sh as written there.
names_check=$(docker run --rm --entrypoint /bin/bash "$image" -c 'eval "$(grep -E "^(APK_NAME_RE|PIP_SPEC_RE)=" /run.sh)"
    for n in git git=2.47.0-r0 cmd:ping; do [[ $n =~ $APK_NAME_RE ]] || echo "apk rejects $n"; done
    for n in --ha-cli -p "git vim"; do [[ $n =~ $APK_NAME_RE ]] && echo "apk accepts $n"; done
    for n in "pandas[all]" requests==2.31.0 "foo>=1,<2"; do [[ $n =~ $PIP_SPEC_RE ]] || echo "pip rejects $n"; done
    for n in "-r x" --index-url=x; do [[ $n =~ $PIP_SPEC_RE ]] && echo "pip accepts $n"; done; true' 2>&1)
[ -z "$names_check" ] || fail "package name rules on musl: $names_check"
echo "Image: Alpine $release, Python $python, Node $node_major, $tmux_version, musl $musl, claude $claude_out, HA plugin $plugin_version"

# --- 2. /data as Alpine 3.21 left it -----------------------------------------

site="$data/packages/python/venv/lib/python3.12/site-packages/six-1.16.0.dist-info"
mkdir -p "$site" "$data/packages/lib" "$config"
printf 'home = /usr/bin\ninclude-system-site-packages = false\nversion = 3.12.16\n' \
    > "$data/packages/python/venv/pyvenv.cfg"
printf 'Metadata-Version: 2.1\nName: six\nVersion: 1.16.0\n' > "$site/METADATA"
# Like a real venv: bin/python3 points at the system interpreter.
mkdir -p "$data/packages/python/venv/bin"
ln -s /usr/bin/python3 "$data/packages/python/venv/bin/python3"
: > "$site/REQUESTED"
printf 'not a library\n' > "$data/packages/lib/libstdc++.so.6"

# n53: what another app could put into /config. Building the venv from there
# without python -I runs it instead of Python's own module.
printf 'open("/data/hijacked", "w").close()\n' > "$config/venv.py"
# n52: a program in the pane that writes the clipboard, or asks for it and
# notes the answer (a terminal answers on the program's input).
cat > "$work/osc52.py" << 'EOF'
import base64, os, select, sys, tty
mode, path = sys.argv[1:]
if mode == "write":
    os.write(1, b"\033]52;c;" + base64.b64encode(b"written by OSC 52") + b"\007")
    open(path, "wb").close()
else:
    tty.setraw(0)
    os.write(1, b"\033]52;c;?\007")
    answer = os.read(0, 4096) if select.select([0], [], [], 3)[0] else b""
    with open(path + ".new", "wb") as out:
        out.write(answer)
    os.rename(path + ".new", path)
EOF

# --- 3. Boot against a Supervisor that never answers --------------------------

# Home Assistant's network as the Supervisor creates it (supervisor/const.py,
# supervisor/docker/network.py): the Supervisor, and with it ingress, at
# 172.30.32.2, apps in 172.30.33.0/24, the host at the gateway address.
supervisor_ip=172.30.32.2
gateway_ip=172.30.32.1
docker network create --subnet 172.30.32.0/23 --ip-range 172.30.33.0/24 \
    --gateway "$gateway_ip" "$network" >/dev/null
# The app reaches the Supervisor as http://supervisor (bashio's default). This
# one accepts every connection on port 80 and never sends a byte back.
docker run -d --name "$silent" --network "$network" --ip "$supervisor_ip" --network-alias supervisor \
    --entrypoint node "$image" \
    -e "require('net').createServer(() => {}).listen(80)" >/dev/null
# Wait until it listens: a read that finds the port closed fails at once and
# would never reach the time limit.
wait_listening() {
    local listening=false
    for _ in $(seq 1 30); do
        if docker exec "$silent" node -e \
                "require('net').connect(80, '127.0.0.1').on('connect', () => process.exit(0)).on('error', () => process.exit(1))" \
                >/dev/null 2>&1; then
            listening=true
            break
        fi
        sleep 1
    done
    [ "$listening" = true ] || fail "the stand-in Supervisor does not listen on port 80"
}
wait_listening

# Starts the app container and waits for the panel and ttyd. Extra arguments go
# to docker run (e.g. -e SUPERVISOR_TOKEN=...).
boot() {
    local up=false
    docker run -d --name "$name" --network "$app_network" "$@" \
        -v "$data:/data" -v "$config:/config" -v "$work/osc52.py:/osc52.py:ro" "$image" >/dev/null
    for _ in $(seq 1 90); do
        if [ "$(docker inspect -f '{{.State.Running}}' "$name")" != "true" ]; then
            fail "the container stopped during startup"
        fi
        if in_container 'curl -fsS --max-time 2 http://127.0.0.1:7680/health' >/dev/null 2>&1 && \
                in_container 'pgrep -x ttyd' >/dev/null 2>&1; then
            up=true
            break
        fi
        sleep 2
    done
    [ "$up" = true ] || fail "the panel (/health on 7680) and ttyd did not both come up within 180 s"
}

boot

# --- 4. What startup did -------------------------------------------------------

log=$(docker logs "$name" 2>&1)
grep -q 'Something went wrong contacting the API' <<< "$log" || \
    fail "no failed Supervisor API call in the log: the option-read path was not exercised"
# One wait for the silent Supervisor, then defaults at once (read_option).
timeouts=$(grep -c 'The Supervisor did not answer within 10s' <<< "$log" || true)
[ "$timeouts" = 1 ] || \
    fail "expected the option read to run into its time limit exactly once, saw it $timeouts times"
grep -q 'Starting web terminal' <<< "$log" || fail "startup never reached the web terminal"
# A failed read must come back as the default, not empty (bashio returns empty
# output with status 0 when read on the left of ||).
grep -q 'Auto-launch Claude: true' <<< "$log" || \
    fail "auto_launch_claude did not fall back to its default 'true'"
in_container 'tmux has-session -t claude' || \
    fail "the tmux session 'claude' is gone (empty launch command?)"
in_container 'tmux source-file /data/home/.tmux.conf' || \
    fail "tmux 3.7 rejects the generated /data/home/.tmux.conf"
in_container "grep -qE '^version(_info)? *= *3\\.14' /data/packages/python/venv/pyvenv.cfg" || \
    fail "the persist-install venv was not rebuilt for Python 3.14"
in_container "/data/packages/python/venv/bin/python -c 'import six'" || \
    fail "the package from the 3.12 venv was not reinstalled"
in_container '[ ! -e /data/packages/python/.reinstall-pending ]' || \
    fail "the reinstall list is still pending"
in_container '[ -f /data/packages/stale-alpine-3.21/lib/libstdc++.so.6 ]' || \
    fail "the stale libstdc++ copy was not moved out of LD_LIBRARY_PATH"
[ "$(in_container 'cat /data/packages/.alpine-release')" = "3.24" ] || \
    fail "the Alpine release was not recorded"
# The silent Supervisor leaves the takeover check undecided, so plugin and
# status line skip before they read their options (n33; R2, unreadable
# options, is covered by tests/test-ha-plugin.sh and tests/test-statusline.sh)
# and leave ~/.claude alone; a takeover offered later still finds it untouched.
in_container "[ -e /data/migration/undecided ]" || \
    fail "a failed takeover check did not leave /data/migration/undecided"
grep -q 'Home Assistant plugin: a data takeover offer is open or could not be checked' <<< "$log" || \
    fail "the plugin step did not skip while the takeover check was undecided"
grep -q 'Status line: a data takeover offer is open or could not be checked' <<< "$log" || \
    fail "the status line step did not skip while the takeover check was undecided"
in_container "[ ! -f /data/home/.claude/settings.json ] || ! jq -e 'has(\"statusLine\")' /data/home/.claude/settings.json" || \
    fail "a status line was written although the Supervisor did not answer"

# n53: the venv above was built by run.sh, which must not have run /config/venv.py.
in_container '[ ! -e /data/hijacked ]' || fail "startup ran /config/venv.py while building the venv"
# The same by hand, the way a user does it: from /config, without a venv.
in_container 'rm -rf /data/packages/python/venv && cd /config && persist-install --python six' > /dev/null || \
    fail "persist-install --python six failed in /config"
in_container '[ ! -e /data/hijacked ]' || fail "persist-install ran /config/venv.py"
in_container "/data/packages/python/venv/bin/python -c 'import six'" || \
    fail "persist-install --python did not install six"
# Without -I this Python does run it; otherwise the checks above prove nothing.
in_container 'cd /config && python3 -m venv /tmp/hijack-check; [ -e /data/hijacked ]' || \
    fail "the planted /config/venv.py does not work, so its absence proves nothing"
in_container 'rm -f /data/hijacked'

# n52: clipboard writes reach tmux (/copy), reads stay unanswered.
[ "$(in_container 'tmux show -gv set-clipboard')" = on ] || fail "tmux set-clipboard is not on"
get_clipboard=$(in_container 'tmux show -gv get-clipboard') || fail "tmux does not know get-clipboard"
[ "$get_clipboard" = off ] || fail "tmux get-clipboard is '$get_clipboard', expected off"
# in_pane MODE - run osc52.py in a window of the session, wait until it is done.
in_pane() {
    in_container "rm -f /data/osc52-$1; tmux new-window -d -t claude: 'python3 -I /osc52.py $1 /data/osc52-$1'"
    for _ in $(seq 1 10); do
        in_container "[ -e /data/osc52-$1 ]" && return 0
        sleep 1
    done
    fail "osc52.py $1 did not finish in a tmux window"
}
in_pane write
sleep 1
[ "$(in_container 'tmux show-buffer')" = 'written by OSC 52' ] || \
    fail "an OSC 52 write did not reach tmux; /copy would not work"
in_pane read
answer=$(in_container 'cat /data/osc52-read' | od -An -c)
[ -z "$answer" ] || fail "tmux told a program in the pane what was copied last: $answer"
# With tmux's own default the same question is answered.
in_container 'tmux set -g get-clipboard buffer'
in_pane read
in_container '[ -s /data/osc52-read ]' || \
    fail "tmux does not answer with get-clipboard buffer either, so the check above proves nothing"
in_container 'tmux set -g get-clipboard off; rm -f /data/osc52-read /data/osc52-write'

# n53: run.sh runs in /, the terminal opens in /config - also when the session
# ended and the wrapper creates it again (ttyd runs it in /, on a terminal).
pane_folder() {
    in_container "tmux display-message -p -t claude '#{pane_current_path}'" 2>/dev/null || true
}
[ "$(pane_folder)" = /config ] || fail "the terminal opens in '$(pane_folder)', expected /config"
main_cwd=$(in_container 'readlink /proc/$(pgrep -o -x ttyd)/cwd')
[ "$main_cwd" = / ] || fail "ttyd runs in '$main_cwd', expected /"
in_container 'tmux kill-session -t claude'
docker exec -d -t -w / -e HOME=/data/home -e CLAUDE_LAUNCH_CMD='sleep 300' "$name" /usr/local/bin/tmux-claude
for _ in $(seq 1 10); do
    [ -z "$(pane_folder)" ] || break
    sleep 1
done
[ "$(pane_folder)" = /config ] || \
    fail "the session the wrapper creates opens in '$(pane_folder)', expected /config"

# --- 5. Second start: a broken library copy, no release change (n10) ----------

# The quarantine only runs on a release change, so this copy stays where it is.
# The app's own services must not load it; the terminal session still gets the
# folder.
in_container "printf 'not a library\\n' > /data/packages/lib/libstdc++.so.6"
# Same-named copies of node and curl where persist-install puts programs (n20).
# They log the PATH they were started with and fail. Startup and the services
# run with the system first, so no line may come from them; the terminal
# session (persistent folders first) may run them.
for planted in node curl; do
    docker exec -i "$name" sh -c "cat > /data/packages/bin/$planted && chmod 755 /data/packages/bin/$planted" << EOF
#!/bin/sh
printf '%s\n' "\$PATH" >> /data/planted-$planted.log
exit 97
EOF
done
docker rm -f "$name" >/dev/null
boot

in_container '[ -f /data/packages/lib/libstdc++.so.6 ]' || \
    fail "the broken copy was moved: this start was meant to run without a release change"
library_path_of() {
    in_container "tr '\\000' '\\n' < /proc/$1/environ | grep '^LD_LIBRARY_PATH=' || true"
}
node_pid=$(in_container "pgrep -o -f 'node /opt/image-service/server.js'") || \
    fail "the image service (node) is not running"
ttyd_pid=$(in_container 'pgrep -o -x ttyd') || fail "ttyd is not running"
tmux_pid=$(in_container "tmux display-message -p -t claude '#{pid}'") || \
    fail "the tmux server does not answer"
for service in "node:$node_pid" "ttyd:$ttyd_pid" "tmux server:$tmux_pid"; do
    service_env=$(library_path_of "${service#*:}")
    case "$service_env" in
        */data/packages/lib*) fail "${service%%:*} runs with /data/packages/lib on LD_LIBRARY_PATH ($service_env)" ;;
    esac
done
session_env=$(in_container 'tmux show-environment -t claude LD_LIBRARY_PATH') || \
    fail "the tmux session 'claude' has no LD_LIBRARY_PATH"
case "$session_env" in
    LD_LIBRARY_PATH=/data/packages/lib*) ;;
    *) fail "the tmux session 'claude' lacks /data/packages/lib: $session_env" ;;
esac
login_env=$(in_container "bash -lc 'printf %s \"\$LD_LIBRARY_PATH\"'")
case "$login_env" in
    /data/packages/lib*) ;;
    *) fail "a login shell lacks /data/packages/lib: '$login_env'" ;;
esac

# n20: the services run with the system's programs first, the session and
# login shells with the persistent ones first.
path_of() {
    in_container "tr '\\000' '\\n' < /proc/$1/environ | sed -n 's/^PATH=//p'"
}
for service in "node:$node_pid" "ttyd:$ttyd_pid" "tmux server:$tmux_pid"; do
    service_path=$(path_of "${service#*:}")
    case "$service_path" in
        /data/packages*|'') fail "${service%%:*} runs with PATH '$service_path' (persistent folders first or none)" ;;
    esac
done
session_path=$(in_container 'tmux show-environment -t claude PATH') || fail "the tmux session 'claude' has no PATH"
case "$session_path" in
    PATH=/data/packages/bin:*) ;;
    *) fail "the tmux session 'claude' lacks the persistent folders first: $session_path" ;;
esac
# The session environment alone proves nothing for the first pane: tmux puts
# the PATH of the client that ran new-session there (spawn.c), which hid the
# 3.6.2 bug from the check above. Read what Claude and the session picker run
# with: the pane's own process.
pane_pid=$(in_container "tmux display-message -p -t claude '#{pane_pid}'") || \
    fail "the tmux session 'claude' has no pane"
pane_path=$(path_of "$pane_pid")
case "$pane_path" in
    /data/packages/bin:*) ;;
    *) fail "the session's first pane (Claude, session picker) runs with PATH '$pane_path'" ;;
esac
pane_ld=$(library_path_of "$pane_pid")
case "$pane_ld" in
    LD_LIBRARY_PATH=/data/packages/lib*) ;;
    *) fail "the session's first pane lacks /data/packages/lib: '$pane_ld'" ;;
esac
login_path=$(in_container "bash -lc 'printf %s \"\$PATH\"'")
case "$login_path" in
    /data/packages/bin:*) ;;
    *) fail "a login shell lacks the persistent folders first: '$login_path'" ;;
esac
for planted in node curl; do
    from_services=$(in_container "[ ! -f /data/planted-$planted.log ] || grep -v '^/data/packages/bin' /data/planted-$planted.log || true")
    [ -z "$from_services" ] || fail "startup or a service ran the planted $planted (PATH: $from_services)"
done
in_container 'rm -f /data/packages/bin/node /data/packages/bin/curl /data/planted-node.log /data/planted-curl.log'

# --- 6. Third start: a Supervisor that answers (n21, p19, p18) ----------------

# The real bashio meets options that are missing (remote_control_session_name,
# the package lists): no "null" may come of them.
docker rm -f "$name" "$silent" >/dev/null
# answering_supervisor OPTIONS - extra arguments go to docker run.
answering_supervisor() {
    local fake_options="$1"
    shift
    docker run -d --name "$silent" --network "$app_network" "$@" --network-alias supervisor \
        -e FAKE_OPTIONS="$fake_options" \
        -v "$tests_dir/ci-fake-supervisor.js:/fake-supervisor.js:ro" \
        --entrypoint node "$image" /fake-supervisor.js >/dev/null
    wait_listening
}
answering_supervisor \
    '{"auto_launch_claude":true,"remote_control":true,"login_notification":true,"home_assistant_plugin":true,"statusline":[]}' \
    --ip "$supervisor_ip"
boot -e SUPERVISOR_TOKEN=ci-token
log=$(docker logs "$name" 2>&1)

if grep -q 'The Supervisor did not answer' <<< "$log"; then
    fail "the answering Supervisor ran into the time limit"
fi
grep -q 'Remote Control enabled' <<< "$log" || fail "remote_control from the options did not arrive"
if grep -q 'Installing: null' <<< "$log"; then
    fail "a missing package list was installed as a package named null"
fi
launch_cmd=$(in_container 'tmux show-environment -g CLAUDE_LAUNCH_CMD') || \
    fail "the tmux server has no CLAUDE_LAUNCH_CMD"
case "$launch_cmd" in
    *"--remote-control null"*) fail "Claude starts with the session name null: $launch_cmd" ;;
    *"--remote-control"*) ;;
    *) fail "Claude starts without --remote-control: $launch_cmd" ;;
esac

# n33: the answering Supervisor lets the takeover check decide (no older app).
grep -q "App migration: nothing to offer (no-old-app)" <<< "$log" || \
    fail "the takeover check did not decide: $(grep "App migration" <<< "$log" || true)"
in_container "[ ! -e /data/migration/undecided ]" || \
    fail "/data/migration/undecided survived a decided takeover check"

# p19: installed from the bundled copy, enabled, remembered.
grep -q 'Home Assistant plugin: installed 2.1.4' <<< "$log" || fail "the Home Assistant plugin was not installed"
plugins=$(docker exec -e HOME=/data/home "$name" claude plugin list --json) || fail "claude plugin list failed"
jq -e '[.[] | select(.id == "homeassistant-config@claude-homeassistant-plugins" and .version == "2.1.4" and .enabled == true)] | length == 1' \
    <<< "$plugins" > /dev/null || fail "the Home Assistant plugin is not installed and enabled: $plugins"

# p18: our status line in settings.json, Home Assistant read with the token.
in_container "jq -e '.statusLine.command == \"/usr/local/bin/ha-statusline\" and .statusLine.refreshInterval == 30' /data/home/.claude/settings.json" \
    > /dev/null || fail "settings.json has no Home Assistant status line"
grep -q 'Home Assistant status line enabled' <<< "$log" || fail "enabling the status line was not logged"
# --refresh waits for a refresh started elsewhere (n32; until 3.6.3 it returned
# at once, review M7). The loop below stays as a safety margin.
in_container 'HOME=/data/home ha-statusline --refresh' || fail "ha-statusline --refresh failed against the Supervisor"
home_line=''
for _ in $(seq 1 15); do
    home_line=$(in_container 'HOME=/data/home ha-statusline --home')
    case "$home_line" in
        *"Kitchen smoke"*) break ;;
    esac
    sleep 2
done
case "$home_line" in
    *"Kitchen smoke"*) ;;
    *) fail "the home line does not show the smoke alert: $home_line" ;;
esac
requests=$(docker exec "$silent" cat /tmp/requests.log)
grep -q '^GET /core/api/states token$' <<< "$requests" || \
    fail "the status line did not ask Home Assistant with the token: $requests"
if grep -q ' no-token$' <<< "$requests"; then
    fail "a request reached the Supervisor without the token: $requests"
fi

# p22: the version the Supervisor passed to the build.
app_version=$(sed -n 's/^version: *"\(.*\)"$/\1/p' "$tests_dir/../claude-workbench/config.yaml")
shown_version=$(in_container 'curl -fsS http://127.0.0.1:7680/config' | jq -r .version)
if [ -z "$app_version" ] || [ "$shown_version" != "$app_version" ]; then
    fail "the panel shows version '$shown_version', config.yaml says '$app_version'"
fi

# p23: Claude's login link as a notification.
notifications() {
    docker exec "$silent" sh -c 'cat /tmp/notifications.jsonl 2>/dev/null || true'
}
# The link of the newest notification, or nothing when it was removed.
notified_link() {
    notifications | tail -n 1 | jq -r 'select(.service == "create") | .body.message' | \
        sed -n 's/^\[Open the Claude login page\](\(.*\))$/\1/p'
}
wait_removed() {
    for _ in $(seq 1 40); do
        if [ "$(notifications | tail -n 1 | jq -r .service)" = dismiss ]; then
            return 0
        fi
        sleep 1
    done
    fail "$1: the login notification was not removed: $(notifications)"
}
# An old one from before the restart goes at once.
wait_removed "at start"
[ "$(notifications | wc -l)" -eq 1 ] || fail "more than the removal at start was asked for: $(notifications)"

# A made-up login screen, laid out like Claude's in a 46-column pane: one column
# short of the edge, the rest of the link starts with a letter. The program is
# called claude, because only Claude's screen counts.
login_link='https://claude.ai/oauth/authorize?_8E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
docker exec -i "$name" sh -c 'mkdir -p /data/made-up && cat > /data/made-up/claude && chmod 755 /data/made-up/claude' << EOF
#!/bin/bash
sleep 3
printf '%s\n' 'Use the url below to sign in' '' '${login_link:0:45}' '${login_link:45}' '' 'Paste code here if prompted >'
sleep 300
EOF
in_container 'tmux new-window -d -t claude: -n login /data/made-up/claude && tmux resize-window -t claude:login -x 46 -y 30'
for _ in $(seq 1 40); do
    [ -z "$(notified_link)" ] || break
    sleep 1
done
[ "$(notified_link)" = "$login_link" ] || \
    fail "expected a notification with $login_link, got: $(notifications); screen: $(in_container 'tmux capture-pane -p -t claude:login')"
sleep 12
[ "$(notifications | jq -r .service | grep -c create)" -eq 1 ] || fail "the same link was posted again: $(notifications)"
in_container 'tmux kill-window -t claude:login'
wait_removed "Claude ended"

# The real one, without a login: Enter takes the default on every screen of its
# first run, which leads to the login link. That part belongs to Claude and may
# change with any version, so not getting there is a warning; a link on screen
# that is not posted, or not posted whole, is a failure.
in_container 'mkdir -p /data/login-home && tmux new-window -d -t claude: -n real \
    "env HOME=/data/login-home /usr/local/bin/claude" && tmux resize-window -t claude:real -x 80 -y 40'
real_screen() {
    in_container 'tmux capture-pane -p -t claude:real' 2>/dev/null || true
}
on_login_screen=false
for _ in $(seq 1 20); do
    sleep 3
    # grep without -q: an early exit would SIGPIPE tr under pipefail.
    if real_screen | tr -d ' \n' | grep 'oauth/authorize?' > /dev/null; then
        on_login_screen=true
        break
    fi
    in_container 'tmux send-keys -t claude:real Enter' 2>/dev/null || true
done
if [ "$on_login_screen" = true ]; then
    echo "Claude's login screen at 80 columns:"
    real_screen
    for _ in $(seq 1 30); do
        [ -z "$(notified_link)" ] || break
        sleep 1
    done
    real_link=$(notified_link)
    [ -n "$real_link" ] || fail "Claude shows a login link, but no notification came"
    # In one row at 600 columns, so nothing has to be put together.
    in_container 'tmux resize-window -t claude:real -x 600 -y 40'
    whole=''
    for _ in $(seq 1 15); do
        whole=$(real_screen | grep -oE 'https://[^ ]*oauth/authorize\?[^ ]+' | tail -n 1 || true)
        [ "$whole" != "$real_link" ] || break
        sleep 1
    done
    [ "$whole" = "$real_link" ] || fail "posted '$real_link', Claude shows '$whole'"
    in_container 'tmux kill-window -t claude:real' || fail "the real Claude ended by itself"
    wait_removed "the real Claude ended"
else
    echo "::warning::Claude's login screen was not reached, so the login notification was only checked with a made-up one"
    real_screen
    in_container 'tmux kill-window -t claude:real' 2>/dev/null || true
fi
log=$(docker logs "$name" 2>&1)
grep -q 'Posted the login link as a Home Assistant notification' <<< "$log" || fail "posting the login link was not logged"
if grep -q 'oauth/authorize' <<< "$log"; then
    fail "the app log contains a login link"
fi

# n57: the session picker in the real tmux, first 80 columns wide, then as
# narrow as a phone.
picker_screen() {
    in_container 'tmux capture-pane -p -t claude:picker' 2>/dev/null || true
}
picker_keys() {
    in_container "tmux send-keys -t claude:picker $1"
}
picker_width() {
    in_container "tmux resize-window -t claude:picker -x $1 -y 40"
}
# wait_picker WHAT TEXT - until TEXT is on the screen.
wait_picker() {
    for _ in $(seq 1 40); do
        if grep -qF -- "$2" <<< "$(picker_screen)"; then
            return 0
        fi
        sleep 1
    done
    fail "session picker, $1: no '$2' on the screen: $(picker_screen)"
}
# tmux joins wrapped rows with -J: as many rows as without means none wrapped.
# After a resize tmux wraps the old picture at once, the picker draws a new one
# within about a second, so this waits for it.
expect_unwrapped() {
    for _ in $(seq 1 15); do
        if [ "$(picker_screen | wc -l)" = "$(in_container 'tmux capture-pane -pJ -t claude:picker' | wc -l)" ]; then
            return 0
        fi
        sleep 1
    done
    fail "session picker, $1: a line wraps: $(picker_screen)"
}
rule() {
    printf '═%.0s' $(seq 1 "$1")
}
in_container 'tmux new-window -d -t claude: -n picker /usr/local/bin/claude-session-picker && tmux resize-window -t claude:picker -x 80 -y 40'
wait_picker "80 columns" '(default: 1):'
wait_picker "80 columns" '╔'
picker_width 45
wait_picker "45 columns" "Session Picker"
wait_picker "45 columns" "  1) 🆕 New session (default)"
wait_picker "45 columns" '(default: 1):'
if grep -q '╔' <<< "$(picker_screen)"; then
    fail "session picker, 45 columns: still the wide frame: $(picker_screen)"
fi
expect_unwrapped "45 columns"
echo "Session picker at 45 columns:"
picker_screen
# Typed, then turned: the 3 is still there, and can still be taken back.
picker_keys 3
wait_picker "typed" '(default: 1): 3'
picker_width 50
wait_picker "50 columns" "$(rule 50)"
wait_picker "typed, then turned" '(default: 1): 3'
picker_width 45
expect_unwrapped "back to 45 columns"
wait_picker "back to 45 columns" "$(rule 45)"
wait_picker "back to 45 columns" '(default: 1): 3'
picker_keys 'BSpace 5 Enter'
wait_picker "login help" 'Enter your choice [1-2]:'
expect_unwrapped "login help"
picker_keys '2 Enter'
wait_picker "back from the login help" '(default: 1):'
exit_number=$(picker_screen | sed -n 's/^ *\([0-9]\)) ❌ Exit.*/\1/p')
picker_keys "$exit_number Enter"
for _ in $(seq 1 20); do
    in_container 'tmux list-windows -t claude -F "#{window_name}"' | grep -x picker > /dev/null || break
    sleep 1
done
if in_container 'tmux list-windows -t claude -F "#{window_name}"' | grep -x picker > /dev/null; then
    fail "session picker: Exit ($exit_number) did not end it: $(picker_screen)"
fi

# The same after a Claude that died in raw mode, on the alternate screen, with
# the cursor hidden and mouse and paste reports on.
docker exec -i "$name" sh -c 'cat > /tmp/crashed.sh' << 'EOF'
stty raw -echo
printf '\033[?1049h\033[?25l\033[?1000h\033[?1006h\033[?2004h\033[>4;2m'
exec /usr/local/bin/claude-session-picker
EOF
in_container 'tmux new-window -d -t claude: -n picker bash /tmp/crashed.sh && tmux resize-window -t claude:picker -x 80 -y 40'
wait_picker "after a crash" '(default: 1):'
modes=$(in_container 'tmux display-message -p -t claude:picker "alternate #{alternate_on} cursor #{cursor_flag} mouse #{mouse_any_flag}"')
[ "$modes" = "alternate 0 cursor 1 mouse 0" ] || fail "session picker after a crash: the terminal has $modes"
picker_keys 5
wait_picker "typed after a crash" '(default: 1): 5'
picker_keys Enter
wait_picker "login help after a crash" 'Enter your choice [1-2]:'
in_container 'tmux kill-window -t claude:picker'

# p24: who may open the panel and the terminal. Prints the HTTP status of the
# page and of a WebSocket to the terminal, e.g. "200 101".
probe='
const http = require("http");
const [, host] = process.argv;
const options = { host, port: 7680, timeout: 5000 };
const ask = (extra) => new Promise((done) => {
    const req = http.request({ ...options, ...extra });
    req.on("upgrade", (res, socket) => { socket.destroy(); done(res.statusCode); });
    req.on("response", (res) => { res.resume(); done(res.statusCode); });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (err) => done(err.code || err.message));
    req.end();
});
(async () => {
    const page = await ask({ path: "/" });
    const socket = await ask({ path: "/terminal/ws", headers: {
        Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Protocol": "tty" } });
    console.log(page, socket);
    process.exit(0);
})();'
other_app_ip=172.30.33.200
app_ip_of() {
    docker inspect -f "{{(index .NetworkSettings.Networks \"$network\").IPAddress}}" "$name"
}
# expect_access WHO EXPECTED COMMAND... - COMMAND runs node with the probe.
expect_access() {
    local who="$1" expected="$2" got
    shift 2
    got=$("$@" 2>&1) || fail "the access check from $who did not run: $got"
    [ "$got" = "$expected" ] || fail "access from $who: got '$got', expected '$expected'"
}
expect_only_ingress() {
    local app_ip
    app_ip=$(app_ip_of)
    # Ingress first: a guard that only holds until the proxy's first request
    # would show here.
    expect_access "ingress ($supervisor_ip)" "200 101" docker exec "$silent" node -e "$probe" "$app_ip"
    expect_access "the container itself" "200 101" docker exec "$name" node -e "$probe" 127.0.0.1
    expect_access "another app ($other_app_ip)" "403 403" docker run --rm --network "$network" \
        --ip "$other_app_ip" --entrypoint node "$image" -e "$probe" "$app_ip"
    expect_access "the host ($gateway_ip)" "403 403" docker run --rm --network host \
        --entrypoint node "$image" -e "$probe" "$app_ip"
    log=$(docker logs "$name" 2>&1)
    for address in "$other_app_ip" "$gateway_ip"; do
        [ "$(grep -c "Refused a connection from $address: only Home Assistant ingress may connect" <<< "$log")" = 1 ] || \
            fail "expected exactly one log line for the refused address $address"
    done
}
expect_only_ingress

# p25: nothing to replace so far, so nothing may have been said or changed.
if grep -q 'claude in the terminal led to' <<< "$log"; then
    fail "a fresh install's claude link was replaced"
fi
# What an old `claude update` leaves behind, for the next start to find.
# The broken libstdc++ copy from section 5 goes: a login shell would load it.
in_container 'rm -f /data/packages/lib/libstdc++.so.6'
docker exec -i "$name" sh -c 'mkdir -p /data/old-claude && cat > /data/old-claude/2.0.0 &&
    chmod 755 /data/old-claude/2.0.0 && ln -sfn /data/old-claude/2.0.0 /data/home/.local/bin/claude' << 'EOF'
#!/bin/sh
echo '2.0.0 (Claude Code)'
EOF

# A restart with nothing changed leaves the plugin alone. The switch for local
# runs must not open an app that has a Supervisor (p24).
docker rm -f "$name" >/dev/null
boot -e SUPERVISOR_TOKEN=ci-token -e DEV_ALLOW_ANY_CLIENT=1
log=$(docker logs "$name" 2>&1)
grep -q 'Home Assistant plugin: 2.1.4, home_assistant_plugin=true, nothing to do' <<< "$log" || \
    fail "a restart without changes touched the Home Assistant plugin again"
grep -q 'DEV_ALLOW_ANY_CLIENT is ignored' <<< "$log" || \
    fail "DEV_ALLOW_ANY_CLIENT was not reported as ignored"
expect_only_ingress

# p25: the old version no longer stands in front of the app's Claude.
native=$(in_container 'readlink /data/home/.local/bin/claude')
[ "$native" = /usr/local/bin/claude ] || fail "the old claude link still leads to '$native'"
grep -q 'claude in the terminal led to the older version 2\.0\.0 (/data/old-claude/2\.0\.0)' <<< "$log" || \
    fail "replacing the old claude was not logged"
in_container '[ -f /data/old-claude/2.0.0 ]' || fail "the old claude file was deleted"
typed=$(in_container "timeout 60 bash -lc 'claude --version'") || fail "claude in a login shell failed: $typed"
[ "$typed" = "$claude_out" ] || fail "claude in the terminal is '$typed', the app's is '$claude_out'"

# --- 7. A restored backup: /data/npm is not in it (p09) -------------------------

# The persistent Claude is wanted, its update on start is off, and the link in
# the terminal's folder still leads to it.
restored_options='{"auto_launch_claude":true,"use_persistent_claude":true,"auto_update_claude_on_start":false}'
in_container 'rm -rf /data/npm && ln -sfn /data/npm/bin/claude /data/home/.local/bin/claude'
docker rm -f "$name" "$silent" >/dev/null

# Without internet the image's Claude runs. npm would try for over a minute.
docker network create --internal "$offline_network" >/dev/null
app_network=$offline_network
answering_supervisor "$restored_options"
boot -e SUPERVISOR_TOKEN=ci-token -e npm_config_fetch_retries=0
log=$(docker logs "$name" 2>&1)
grep -q 'using the Claude Code from the app image' <<< "$log" || \
    fail "restored without internet: the log does not say which Claude runs"
typed=$(in_container "timeout 60 bash -lc 'claude --version'") || \
    fail "restored without internet: claude in the terminal does not start: $typed"
[ "$typed" = "$claude_out" ] || fail "restored without internet: claude is '$typed', the image has '$claude_out'"

# With internet the next start installs it, although the update is off.
docker rm -f "$name" "$silent" >/dev/null
app_network=$network
answering_supervisor "$restored_options" --ip "$supervisor_ip"
boot -e SUPERVISOR_TOKEN=ci-token
log=$(docker logs "$name" 2>&1)
grep -q 'Persistent Claude override: install completed' <<< "$log" || \
    fail "restored: the persistent Claude was not installed: $(grep 'Persistent Claude' <<< "$log" || true)"
for link in /usr/local/bin/claude /data/home/.local/bin/claude; do
    [ "$(in_container "readlink $link")" = /data/npm/bin/claude ] || \
        fail "restored: $link leads to $(in_container "readlink $link")"
done
in_container "timeout 60 bash -lc 'claude --version'" || fail "restored: the installed Claude does not start"

echo "Boot smoke test passed"
